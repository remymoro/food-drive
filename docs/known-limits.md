# Known limits

What the application does not guarantee yet. Each one must be settled before any
real use.

## Two actions at the same time

`FoodDriveTransaction` makes the actions on one food drive run one after the other,
each one entirely or not at all. Every use case that changes a food drive goes through
it, except its creation: there is no row to lock yet, and the database refuses two food
drives of the same year.

The directory is not locked. A center that leaves it while an action runs is seen by
the next action only.

## Events are not published atomically

The aggregate is saved, then the event is published. A failure in between loses
the event.

| Lost event | Effect today | Recovery |
| --- | --- | --- |
| `center-completed` | The closure is never requested | Reopen the center and declare it done again |
| `store-removed` | The closure may never be requested | Reopen a center and declare it done again |
| `center-reopened` | The request stays | The approval checks the centers again and refuses |
| `food-drive-started` | Some centers are not notified | None |

Planned: save the event in the same transaction as the aggregate, publish it
afterwards, and keep listeners safe to run twice. No message broker.
