# Security & Privacy Specification — Mchat Multi-Group, @Username, Theme & 60-Day Name Lock

## Critical Invariants
1. **Per-User Mchat Preferences (`/users/{userId}/private/mchat_prefs`)**:
   - Strictly isolated to `isOwner(userId)` for get, create, update, and delete. No admin or peer read/write access; changing a chat background theme or hiding the community group affects ONLY that user's account.
2. **60-Day Display Name Change Cooldown (`/users/{userId}`)**:
   - Public user display names can change at most once every 60 days (`request.time >= existing().nameChangedAt + duration.value(60, 'd')` once `nameChangedAt` is set).
   - Non-name profile fields (`bio`, `photoURL`, `photoCleared`, `username`, `profileDetailsPublic`) can still be updated freely without altering `nameChangedAt`.
   - `previousNames` holds up to 20 bounded historical objects `{ name: string(1..80), changedAtMs: int }`.
   - `role`, `verificationBadge`, and `accountStatus` remain strictly uneditable by non-admins.
3. **Unique @Username Registry (`/usernames/{usernameLower}`)**:
   - Valid format `^[a-z0-9_]{3,24}$`.
   - `allow get` only (no bulk `list`) so link resolution (`?u=<username>`) works cleanly without exposing full user directory scraping to anonymous visitors.
   - `create` requires `isNotSuspended()`, `incoming().uid == request.auth.uid`, valid schema, and server timestamps (`request.time`).
   - `update`/`delete` restricted to `isOwner(existing().uid)` (or `isAdmin()` delete).
4. **User-Created WhatsApp-Style Chat Groups (`/chat_groups/{groupId}`)**:
   - **Master Membership Gate**: Only users with an active membership doc `/chat_groups/{groupId}/members/{request.auth.uid}` (`status == 'active'`) can read messages, edit (if permitted), or post messages.
   - **Permissions Matrix**:
     - `sendMessages == 'admins'` → only `role in ['owner', 'admin']` may create messages in `/messages/{messageId}`.
     - `sendMessages == 'all'` → any active member may create messages.
     - `editInfo == 'admins'` → only `role in ['owner', 'admin']` may update group info (`name`, `description`, `photoURL`, `disappearAfterSeconds`).
     - `editInfo == 'all'` → any active member may update group info (never permissions or `creatorId`).
     - `addMembers == 'admins'` → only `role in ['owner', 'admin']` may create/restore other members in `/members/{memberId}`.
     - `addMembers == 'all'` → any active member may add new members with `role == 'member'`.
     - Only `role in ['owner', 'admin']` may update `permissions`, promote/demote `role` (`admin` <-> `member`, never demoting `'owner'`), kick members (`status == 'kicked'`), or approve/reject `/join_requests/{requesterId}`.
     - `approveNewMembers == true` → non-members CANNOT self-create `/members/{uid}` as `active`; they must create `/join_requests/{request.auth.uid}` (`status == 'pending'`).
     - **Leave Group Choice**: Any member (`isOwner(memberId)`) may update their own `/members/{memberId}` ONLY to set `status == 'left'` and `hiddenFromList` (`true` = leave & hide from list, `false` = leave only), without modifying `role` or un-kicking themselves.
5. **Group Invite Previews (`/group_invites/{inviteCode}`)**:
   - `allow get` (single document by invite code, no `list`) returns non-sensitive invite metadata (`groupName`, `description`, `photoURL`, `membersCount`, `approveNewMembers`) for rendering WhatsApp-style Join/View cards.
   - Creatable/updatable strictly by the group creator or group admin (`role in ['owner', 'admin']`).
6. **Per-User Group Membership Index (`/users/{userId}/group_memberships/{groupId}`)**:
   - Strictly `isOwner(userId)` to read (`get`, `list`) and delete.
   - Creatable/updatable either by `isOwner(userId)` (joining/leaving/hiding) OR by an admin/authorized member of `groupId` (`permissions.addMembers == 'all'` for active member adding someone, or group admin/owner).

## Adversarial Payloads ("Dirty Dozen")
1. **Tampering with `nameChangedAt`**: Owner sends `displayName: "New"` with `nameChangedAt: <past timestamp>` → **Denied** (rule requires `incoming().nameChangedAt == request.time`).
2. **Changing name inside 60 days**: Owner with recent `nameChangedAt` tries changing `displayName` on day 5 → **Denied** (`request.time < existing().nameChangedAt + duration.value(60, 'd')`).
3. **Editing another user's Mchat theme**: Signed-in User A writes `/users/UserB/private/mchat_prefs` → **Denied** (`isOwner('UserB')` false).
4. **Stealing an existing `@username`**: User B calls `update` or `create` on `/usernames/taken_handle` owned by User A → **Denied**.
5. **Non-member reading private group messages**: User C tries `get`/`list` on `/chat_groups/{g}/messages` without `/members/UserC` (`status == 'active'`) → **Denied**.
6. **Kicked or Left user posting messages**: Member with `status == 'left'` or `'kicked'` writes `/chat_groups/{g}/messages/{m}` → **Denied**.
7. **Posting when `sendMessages == 'admins'`**: Normal `role == 'member'` creates message in admin-only group → **Denied**.
8. **Self-promoting to Group Admin**: Normal member updates `/members/{myUid}` to `{ role: 'admin' }` → **Denied**.
9. **Un-kicking self via Invite**: Member with `status == 'kicked'` tries updating `/members/{myUid}` to `status == 'active'` → **Denied**.
10. **Bypassing `approveNewMembers == true`**: Stranger writes directly to `/chat_groups/{g}/members/{strangerUid}` with `status == 'active'` when `approveNewMembers == true` → **Denied**.
11. **Changing group `permissions` as regular member**: Regular `role == 'member'` updates `permissions.sendMessages` on `/chat_groups/{g}` → **Denied**.
12. **Client-spoofed `senderId`**: Active member posts message with `senderId: otherUid` → **Denied** (`incoming().senderId == request.auth.uid`).
