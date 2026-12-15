# Bondcraft rollout — pending server access

Confirmed target: https://admin.happybonding.co.in/.

## Authorization

Existing Happy Bonding business data must remain unchanged. The user explicitly
approved making only AMBASAMUDRAM (`cmtgun1pn0005w4fcala3r2v5`, AMBAI) inactive,
preserving every historical record. Do not deactivate the duplicate PAV branch.
Code preparation is authorized in this isolated working copy. No production
database changes have been performed by this work.

## Verified blockers

The documented owner account signs in successfully. The production organisations
endpoint returns 404. The inspected branch update route does not support `active`.
Local PostgreSQL is unavailable. No local SSH configuration was found at the
standard user SSH path. Obtain the existing server access configuration.

Do not run the ordinary deploy workflow: it also runs unrelated repair scripts,
including an invoice-party repair, outside the user's authorized change scope.
This working copy is older than production: do not deploy it wholesale.

## Prepared operations

Both scripts default to read-only and validate the confirmed production owner or
branch identities. Run only using the confirmed server environment:

```
node scripts/setup-bondcraft.mjs
node scripts/deactivate-ambasamudram.mjs
```

After verifying the read-only results, `--apply` performs the requested operation.
Bondcraft setup is an insert-only transaction. It copies no customer, product,
invoice, balance, bank, address, signature image or other Happy Bonding data.
It generates a random password and emits it only after commit. The `.local`
username is a login identifier, not a functioning email address; email delivery
must not be assumed. Repeated setup refuses to overwrite an existing company or
reset its password. Capture the successful credentials privately for the user.

Branch deactivation updates only AMBAI's `active` flag. It preserves transactions
and user records and does not change PCM or PAV.

## Required before delivering the complete feature

- Add explicit organisation memberships for the existing owner without changing
  their home organisation or password. An owner role must not imply access to all
  organisations globally.
- Resolve each authenticated request against its selected, authorized organisation
  and validate branch and linked-record ownership, including write, backup,
  restore, sync, report and attachment endpoints.
- Add an organisation switcher that clears mounted state and partitions browser
  drafts, offline queues and caches by user and organisation. Block stale requests.
- Audit hardcoded Happy Bonding branding, invoice prefixes, signatures and report
  defaults before giving the new login to the user as ready for business use.
- Test switching, forged IDs, stale requests, staff denial and fresh Bondcraft
  balances in an isolated test database, then verify production read-only.

The setup script alone does NOT provide shared-owner switching. Do not describe
the feature or generated login as fully ready until these checks pass. Scripts
have only been syntax checked; no database integration test has run yet.
