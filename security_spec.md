# Security Specification — 마음 연결소

## 1. Data Invariants
1. **Zero PII Exposure**: `/users/{userId}` stores only randomized nickname, default avatar ID/tone, worry tags, and completed mission IDs—never email, phone, or legal name. Only the owning `request.auth.uid` can read or write `/users/{userId}`.
2. **Identity Integrity**: Every post, reply, empathy marker, chat room initiation, and chat message must bind `authorUid` / `uid` / `senderUid` / `initiatorUid` strictly to `request.auth.uid`.
3. **Public Board vs Private Chat Isolation**: `/posts` and `/posts/{postId}/replies` enforce `visibility == 'public'` on reads and queries; `/chatRooms` and `/chatRooms/{roomId}/messages` strictly enforce `request.auth.uid in resource.data.participantUids` and `size == 2`.
4. **Atomic Empathy & Reply Sync**: Empathy markers (`/posts/{postId}/empathies/{uid}`) and `empathyCount` updates are validated together via `existsAfter` / `exists`.
5. **Terminal State Locking**: Once a `ChatRoom` has `status == 'closed'`, no subsequent updates or new messages are permitted.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/posts/p1` with `request.auth == null`.
2. **Identity Spoofing on Post**: Creating `/posts/p1` with `authorUid: "other_uid" != request.auth.uid`.
3. **Ghost Field Injection (Shadow Update)**: Updating `/posts/p1` with an undeclared field `isFeatured: true`.
4. **ID Poisoning**: Creating `/posts/bad$id..with..slash` or a 200-char document ID.
5. **Array Overflow**: Creating `/posts/p1` with 10 tags (`tags.size() > 4`).
6. **Cross-User Profile Read**: Reading `/users/other_uid` as `request.auth.uid == "attacker_uid"`.
7. **Unauthorized Empathy Manipulation**: Updating `/posts/p1` `empathyCount` by `+99` without creating `/posts/p1/empathies/{uid}`.
8. **Orphaned Reply Write**: Creating `/posts/nonexistent/replies/r1`.
9. **Chat Room Scraping (List)**: Listing `/chatRooms` without matching `participantUids`.
10. **Closed Chat Room Message Injection**: Creating a message in `/chatRooms/room1/messages/m1` when parent `status == 'closed'`.
11. **Timestamp Forgery**: Creating `/posts/p1` with client-supplied `createdAt` not equal to `request.time`.
12. **Unverified Email Bypass**: Writing with `request.auth.token.email_verified == false`.
