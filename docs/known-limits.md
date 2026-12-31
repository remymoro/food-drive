# Known limits

What the application does not guarantee yet. Each one must be settled before any
real use.

## Two actions at the same time

Use cases read, decide, then save. Nothing detects that another action saved in
between.

| What happens together | Possible result |
| --- | --- |
| Approval and reopening of a center | A finished food drive with a reopened center, or a center recorded as reopened while the caller gets an error |
| Approval and a store added | A finished food drive with a store that was never weighed |
| The same weighing sent twice at the very same time | One is recorded; the other is refused instead of getting the same answer |
| Two weighings of one store | One is recorded; the other is refused instead of getting the next number |
| Removal of a store and a weighing | A weighing for a store that left |
| Two changes of the same food drive | The second one replaces the first; an event of the closure history can be lost |
| Two changes of the participation of a store, or of the progress of a center | Both events take the same place in the history: the second one is lost without an error |
| Approval and a weighing | A weighing recorded on a food drive that has just finished |

`FoodDriveTransaction` makes the actions on one food drive run one after the other,
each one entirely or not at all. The use cases move to it one by one, with tests that
run two actions together against the real database. The table lists what is left.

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
