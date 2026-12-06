# Run this on each of four SPIKE 3 hubs, with one hand-turned motor in port F.
from hub import port
import motor
import runloop

async def main():
    while True:
        try:
            angle = motor.relative_position(port.F)
            connected = 1
        except OSError:
            angle = 0
            connected = 0
        print('<F,{},{}>'.format(angle, connected))
        await runloop.sleep_ms(50)

runloop.run(main())
