package expo.modules.applock

import android.content.Context
import android.view.KeyEvent
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityHandler

/** Shared between the activity, which receives the keys, and the module, which reports them. */
internal object VolumeKeys {
  /** While true, volume keys go to the app and leave the volume alone. */
  @Volatile
  var captured = false

  @Volatile
  var listener: ((String) -> Unit)? = null
}

class AppLockPackage : Package {
  override fun createReactActivityHandlers(activityContext: Context): List<ReactActivityHandler> =
    listOf(VolumeKeyHandler())
}

private class VolumeKeyHandler : ReactActivityHandler {
  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    val key = name(keyCode) ?: return false
    if (!VolumeKeys.captured) return false
    // Holding a key repeats it; only the first counts as a press
    if (event == null || event.repeatCount == 0) VolumeKeys.listener?.invoke(key)
    return true
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean =
    VolumeKeys.captured && name(keyCode) != null

  private fun name(keyCode: Int): String? = when (keyCode) {
    KeyEvent.KEYCODE_VOLUME_UP -> "up"
    KeyEvent.KEYCODE_VOLUME_DOWN -> "down"
    else -> null
  }
}
