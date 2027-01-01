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

The owner decided that no product is added or changed while a food drive runs. Nothing can
change one yet: rule 56 brings the actions, and has to bring this refusal with them. What
nobody can put elsewhere is weighed as an "other" product, ready before the start.

A weighing keeps the code and the family that the product has when it arrives, not when it was
scanned. Both are the same as long as the rule above holds.

A food drive that is reopened after its products changed would give a new weighing the family of
today, not the one of its year. Nothing can change a product yet, so this cannot happen. It has
to be settled before rule 56 brings these actions.

## What the website says of the data

The page `/donnees-conservees` says what the code keeps. The association still has to approve
its words, the six months of the security log, and how long it keeps its food drives: nothing
removes them yet. The name of the association and a contact are missing, since they belong to
each association and not to the code.
