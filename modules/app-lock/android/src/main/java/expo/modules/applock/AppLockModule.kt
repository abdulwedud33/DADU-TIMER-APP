package expo.modules.applock

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Holds the phone on the countdown with Android's app pinning, which blocks Home,
 * Recents and notifications. Android asks the user to confirm each time.
 */
class AppLockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppLock")

    Events("onVolumeKey")

    OnCreate {
      VolumeKeys.listener = { key -> sendEvent("onVolumeKey", mapOf("key" to key)) }
    }

    OnDestroy {
      VolumeKeys.captured = false
      VolumeKeys.listener = null
    }

    AsyncFunction("lock") {
      VolumeKeys.captured = true
      appContext.currentActivity?.let { pin(it) }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("unlock") {
      VolumeKeys.captured = false
      appContext.currentActivity?.let { unpin(it) }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("close") {
      VolumeKeys.captured = false
      appContext.currentActivity?.let {
        unpin(it)
        it.finishAndRemoveTask()
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }

  private fun isPinned(activity: Activity): Boolean {
    val manager = activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return manager.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
  }

  private fun pin(activity: Activity) {
    if (isPinned(activity)) return
    try {
      activity.startLockTask()
    } catch (_: RuntimeException) {
      // Not in front, or not allowed on this phone: the countdown runs unpinned
    }
  }

  private fun unpin(activity: Activity) {
    if (!isPinned(activity)) return
    try {
      activity.stopLockTask()
    } catch (_: RuntimeException) {
      // Pinned by someone else, such as the user from Recents
    }
  }
}
