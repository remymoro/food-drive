# Known limits

What the application does not guarantee yet. Each one must be settled before any
real use.

## Two actions at the same time

`FoodDriveTransaction` makes the actions on one food drive run one after the other,
each one entirely or not at all. Every use case that changes a food drive goes through
it, except its creation: there is no row to lock yet, and the database refuses two food
drives of the same year.

The changes of the directory also run one after the other, but a food drive does not wait for
them: a center or a store that changes while an action runs is seen by the next action only.

## The stores that never answered before this was written down

The first closure of a food drive writes down its silent stores, with their center of that day.
The food drives that were closed before received the stores of the day of the migration: a store
created in between is among them. They were all invented.

## A center that did nothing leaves no trace in a past food drive

A past food drive shows the centers that have at least one store in it, or that validated their
list. A center without any store that validated nothing is shown until the closure, then no longer:
nothing proves afterwards that it existed that year.

## Listeners only write in the database

An event is published inside the transaction of the action that caused it. The action
and its effects are saved together, or not at all: no event can be lost.

This only holds for what the database can undo. A listener that sends an e-mail or calls
another service would first need the event to be saved, then sent after the transaction.

## The log of a crash has no message

A message can repeat a password, an e-mail or what somebody typed, so the log keeps only
the type of the error, its code and the lines of code it went through. Finding the cause
may then need to play the same action again on invented data.

## Attempts to sign in

The address of an attempt is removed by the next attempt that comes 15 minutes later or
more. The last ones of a season stay until somebody signs in again.

Reserving an attempt briefly locks only the attempts table, across all API servers.
The password is checked after that transaction. A successful sign-in forgets its own
attempt and completed failures from the same login and address, not attempts still
in progress. If a password check crashes, its reservation counts until it expires.

Somebody who sends 50 wrong passwords from many places still locks one login for 15
minutes.

## Somebody who loses a password

There is one administrator, and one account for each center. There is no way yet to change
a password, nor to open an account again once deactivated. Rule 50 brings both.

## The security log

It keeps network addresses for six months: the association still has to confirm that. Old
events are removed by the next one, so the last ones of a season stay longer: a daily
clean-up has to come before go-live. Attempts stopped by the limits are not written down, so
that nobody can fill the disk with them: five refusals in a row already show them.

## The products during a food drive

A food drive weighs the products it found at its start, and nothing adds one later, not even
after a reopening. What nobody can put elsewhere is weighed as an "other" product, which has to
be in the directory before the start. The administrator can read the list before the start, and
is reminded of it: nothing refuses a list without an "other" product, since the code cannot tell
which product is one.

The list that was read and the one that is frozen are the same as long as the directory does not
change in between. Nothing can change a product until rule 56, which has to settle it.

Every product of the directory goes in: none can be turned off until rule 56.

## A lot that is weighed and not recorded yet

It is kept on the computer that weighs, in the storage of the browser, and it comes back there.
Another computer of the same center does not see it: a center has one account and may use several
computers. Signing out does not erase it, since it may be the only trace of what was weighed.
Erasing the data of the browser does, and so may a private window. If reading the saved lot fails,
the screen refuses to start another until a retry reads it. If an editable copy was saved but the
computer cannot mark it as ready to send, the send waits: a restored draft must not be sent twice.
A new lot that was never kept can still be recorded while its page stays open. Validated passages
are kept in a local queue until the server confirms them. A refused passage stays there too,
until it is sent again after a reopening, or abandoned once the server said what it has. Abandoning
leaves no trace on the server: it never knew this lot. The queue is retried while its weighing screen
is open for the same account, even if the device reports that it is online while the server is
unreachable.

Weighing goes on without the network while the page is open. A page that is closed or reloaded
meanwhile only opens again once the network is back. The lot is still there.

It was tried in Chromium: closing the page, going back, no network, a storage that refuses, two
tabs. A power cut, Firefox and Safari were not tried.

A weighing is dated by the server. One that was validated without the network before midnight and
arrives after it is refused, like any late one: the administrator has to reopen the center.

## What the website says of the data

The page `/donnees-conservees` says what the code keeps. The association still has to approve
its words, the six months of the security log, and how long it keeps its food drives: nothing
removes them yet. The name of the association and a contact are missing, since they belong to
each association and not to the code.
