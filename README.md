# We're in tune 2

A party game for one big screen and many phones. This is a separate copy: the first game is not changed.

## Put it online

1. On GitHub, create a new public repository, for example `in-tune-2`.
2. Open "Add file", "Upload files", and drop **all files** from this folder. Press "Commit changes".
3. Open Settings, Pages. Under "Branch" choose `main` and `/ (root)`, then press Save.
4. After one or two minutes open `https://YOUR-NAME.github.io/in-tune-2/host.html` on the big screen.

Firebase needs no change. Both games can use the same database, because every big screen gets its own room code.
If you prefer a second Firebase project, put its database address into `config.js` and publish the text of `database-rules.txt` in its Rules tab.

## New in this game

- 80 emblems. Everybody gets one of their own and can choose another free one on the phone.
- Everyone together: every player has an own emblem, own squares and own mistakes. The phone counts down to the next turn, and a ring closes when it is time to tap.
- Three songs for any day: Ode to Joy, Can-can, Mountain King.
- Settings, "Ring on phones": only in Everyone together, always, or never.

## Music

There are no recordings in this game. The computer plays the notes itself, in arrangements made for this game.

| Song | Composer | Died |
| --- | --- | --- |
| Ode to Joy (Symphony No. 9, 1824) | Ludwig van Beethoven | 1827 |
| Can-can (Orpheus in the Underworld, 1858) | Jacques Offenbach | 1880 |
| Mountain King (In the Hall of the Mountain King, Peer Gynt, 1875) | Edvard Grieg | 1907 |

Recordings of these songs by other people can still be protected. This matters only if you add one as your own song.

## Icons

72 of the emblems use icon shapes from Phosphor Icons (https://phosphoricons.com), MIT licence. The licence text is at the top of `emblems.js` and must stay there.
