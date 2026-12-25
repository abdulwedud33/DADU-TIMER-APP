# Phone test checklist

These can't be checked in a browser. Install the preview APK and note the phone model and Android version. Ideally, test one Pixel or Samsung and one Xiaomi, Oppo, Tecno or Infinix, since those brands limit background apps the most.

## Alerts

- [ ] First start asks for notification permission
- [ ] 1-minute timer, phone locked: rings and vibrates on time
- [ ] 30-minute timer, phone locked and left alone: rings on time
- [ ] 1-minute timer, another app open: notification appears
- [ ] 1-minute timer, app swiped away from recents: still rings
- [ ] 2-round repeat with a break, phone locked: rings after every interval
- [ ] Timer stopped with the volume keys, phone locked past the original end: stays silent
- [ ] App open at zero: rings once, not twice
- [ ] Opening the app clears the finished alert
- [ ] Phone restarted during a 10-minute timer: rings, and the app shows the right state
- [ ] Notifications denied: the app still works, and Settings explains the problem

## Sound and vibration

- [ ] The last 10 seconds tick once per second, in step with the numbers; 3-2-1 is higher
- [ ] At zero, sound and vibration continue for about 12 seconds; a tap stops both
- [ ] The same long alert plays on a locked phone
- [ ] With music playing, the ticks don't make its volume jump up and down
- [ ] All six sounds are pleasant and similar in volume
- [ ] Sound off: silent in the app and while locked
- [ ] Vibration off: no vibration in the app or while locked
- [ ] A preset's own sound plays, both in the app and while locked

## Home screen

- [ ] App name reads ZERO under the icon and in the phone's app settings
- [ ] Icon looks right, including with themed icons turned on
- [ ] The ZERO wordmark shows complete on launch, then moves into the app with no white flash
- [ ] Long-press shortcuts start the last timer and a preset
- [ ] The same shortcuts work with the app closed and already open
- [ ] Widget shows the last timer, and a tap starts it
- [ ] Neither one replaces a timer that is already running

## Screen

- [ ] System bars hide during the countdown and return when it ends
- [ ] Nothing is hidden behind the camera cutout
- [ ] Screen stays on when the setting is on, and sleeps when it is off
- [ ] Largest system font size: every screen is still usable
- [ ] TalkBack can set and start a timer
- [ ] Scrolling over − and + in a form changes nothing

## Lock

- [ ] First start: the notification question comes first, then Android's pinning message
- [ ] Pinned: Home, Recents, Back and the notification shade do nothing
- [ ] Tapping the countdown shows no buttons
- [ ] Volume up, up, down: the countdown stops and the app closes. Reopening shows setup
- [ ] Other volume presses do nothing, and the volume stays the same
- [ ] Screen off and on during a countdown: still pinned, and the volume code still works
- [ ] At zero the phone is unpinned, and the volume keys work normally
- [ ] Repeat timer: stays pinned through every round and break
- [ ] Leaving with Android's own unpin gesture, then opening the app: pins again
- [ ] Pinning declined: the countdown still runs, and the volume code still works

## Battery

- [ ] A 1-hour countdown with the screen on causes no unusual heat or drain
