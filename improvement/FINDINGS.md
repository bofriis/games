# Confirmed observations

## GAMES-0001 · Lunar Lander retains keyboard input when release is missed

**Component**. The keyboard handler stores held keys until a keyup. The flight loop consumes those values each update. A Node fixture ran the original input block with a synthetic EventTarget. For thrust and both rotation directions, all six arrow/WASD variants became active on keydown and cleared on ordinary keyup. A blur and focus with no keyup on that target preserved each active value, and a later keyup cleared it. [Input handler](../lunarlander.html#L183), [flight update](../lunarlander.html#L440), [fixture output](evidence/GAMES-0001-component-01.txt).

**Open player workflow**. Start a local flight, hold thrust or rotation, switch focus while held, release in the other window or tab, then return. Observe whether thrust or rotation persists with no input. Compare a normal release and fresh keypress after returning. Counterexample to check is a browser that delivers keyup to the game or otherwise prevents the observed symptom. Avoid bundling other games or a pause redesign.

| Acceptance ID | Check | State |
| --- | --- | --- |
| INPUT-01 | Normal release and missing-release branches of the existing handler can be exercised | Component passed for the baseline |
| INPUT-02 | Native focus switch and fresh key entry work in the affected standalone game | Integrated reproduction and repair verification pending |
| INPUT-03 | Ordinary controls, including start, flight and restart, work in the user's intended environment | Pending |
