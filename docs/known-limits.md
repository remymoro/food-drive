# Known limits

What the in-memory version does not guarantee. Each one must be settled when the
database arrives, before any real use.

## Two actions at the same time

Use cases read, decide, then save. Nothing detects that another action saved in
between.

| What happens together | Possible result |
| --- | --- |
| Approval and reopening of a center | A finished food drive with a reopened center, or a center recorded as reopened while the caller gets an error |
| Approval and a store added | A finished food drive with a store that was never weighed |
| The same weighing sent twice at the very same time | Two weighings recorded |
| Two weighings of one store | Two weighings with the same number |
| Removal of a store and a weighing | A weighing for a store that left |
| Two changes of the same food drive | The second one replaces the first; an event of the closure history can be lost |
| Approval and a weighing | A weighing recorded on a food drive that has just finished |

Planned: a version number on the food drive, checked when saving, and one
transaction for the reopening and the cancellation of the request. A save based
on an old version is refused and the action is tried again. Recording a weighing
must check that version too. The database also refuses two weighings with the
same id, or the same number for one store. Tests must run the two actions together against the
real database.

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
