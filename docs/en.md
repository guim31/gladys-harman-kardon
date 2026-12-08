# Harman Kardon AVR

Controls Harman Kardon network AV receivers (AVR 151S, 161S, 171S, 370, 1510,
1610, 3700… and some BDS systems) on your local network, with the commands of
the **HK Remote** app: power, volume, mute, source and every remote key. No
account, no cloud.

**Developed without the hardware: feedback welcome.** The protocol comes from
the community (the Home Assistant integration and the libraries it is built
on); it was tested against a faithful simulator, not a real receiver.

## What you get

One device per receiver, in the **Discovery** tab:

- **Power**: turns the receiver on or off;
- **Volume down** and **Volume up**: one step on the receiver display per
  press;
- **Mute (toggle)**: mutes or unmutes;
- **Source**: the list of the configuration.

The receiver **answers none of these commands**: Gladys cannot read its power,
volume, mute or source. Power and source show **the last command sent from
Gladys**, not what the receiver is doing (a change made with the remote is not
seen). The volume has no value, only up and down buttons. A receiver that
leaves the network (most models do in standby, after a few minutes on some
firmwares) is shown off.

## Configuration

1. Give each receiver a fixed IP address in your router. The address is the
   identity of the device in Gladys: a new address creates a new device.
2. **IP addresses of the receivers**: separated by commas, e.g.
   `192.168.1.50, 192.168.1.51`. Add `:port` if the port is not 10025.
3. **Sources**: the names exactly as the receiver shows them on screen
   (`Cable Sat`, `Disc`, `Source A`…), separated by commas. An added device
   follows a change of the list (Gladys 5.2 or later; on 5.1, remove the
   device and add it again).
4. **Network check**: how often Gladys checks that each receiver accepts a
   connection (every minute by default).
5. **Language of the feature names**: used when a device is added.

## Actions

**Test the connection** tries each receiver and tells how many accept the
connection. Red when none does.

## Scenes

- Trigger **Harman Kardon: left or back on the network**: the receiver stopped
  accepting connections (two failed checks in a row) or accepts them again.
  Optional filters: the receiver and the event. Variables: the event (`lost`
  or `restored`) and the name of the receiver.
- Action **Harman Kardon: press a remote key**: any key of the HK Remote app
  (power, volume, mute, sleep timer, play/pause, previous/next, menu
  navigation, home, info, options), pressed 1 to 20 times. To lower the
  volume by five steps: **Volume −**, five presses.
- Action **Harman Kardon: select a source**: a source by its name, the one of
  the list (case aside) or any other name the receiver shows. **Turn on
  first** sends power on, waits 5 seconds, then the source.

A failed action (receiver off the network, unknown key) is shown in red and
logged; the scene goes on.

## Dashboard

The **Harman Kardon remote** widget shows whether the receiver is on the
network, the last power and source commands, and four buttons: power, volume
down, volume up, mute. Settings: the number of presses per volume button
(1, 2, 3 or 5), and the blocks to hide.

## Limits

- Nothing is read back: no real power state, no volume value, no mute state,
  no current source.
- Main zone only (Zone 2 is not offered).
- Some receivers close their network server in standby, or a few minutes
  after power off: they cannot be turned on from Gladys then (an HDMI-CEC or
  infrared bridge can). Firmware with a network standby keeps it.
- The sleep key starts or extends the sleep timer of the receiver; its
  behavior depends on the model.
- Source names must match the receiver exactly; the default list is the one
  of the community libraries.

## Troubleshooting

- **The receiver does not accept the connection**: check its address, that it
  is on, and that the HK Remote app can drive it. Some models must have been
  turned on with the remote or the front button once since the last power cut.
- **A source does nothing**: the name differs from the one on the receiver's
  screen; fix it in **Sources**.
- **Logs**: set `LOG_LEVEL=debug` to see every command and the rare answers
  of the receiver.
