# Security Specification & Dirty Dozen Invariants

## 1. Data Invariants
1. **Owner-Only Isolation**: Every `StudyPlan` and its subcollections (`topics`, `sessions`, `revisions`, `quizzes`) belong strictly to one verified authenticated user (`ownerId == request.auth.uid && request.auth.token.email_verified == true`).
2. **PII Protection**: User profile records (`/users/{userId}`) containing `email` are readable and writable exclusively by `request.auth.uid == userId` with verified email.
3. **Master Gate Relational Integrity**: Subcollection documents under `/studyPlans/{planId}/...` cannot exist without an existing parent `studyPlans/{planId}` document whose `ownerId == request.auth.uid`, and incoming `planId` and `ownerId` must match the parent path and caller UID.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable forever; `updatedAt` must equal `request.time` on both creation and update.
5. **Terminal State Locking**: Once a `StudyQuiz` reaches `status == 'completed'`, subsequent updates to `score`, `correctCount`, `selectedAnswers`, or `status` are denied.
6. **Strict Schema & Size Bounds**: Every string has explicit `.size()` bounds; every array has explicit `.size()` bounds; document IDs match `^[a-zA-Z0-9_\-]+$`; `keys().hasOnly(...)` blocks all shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Plan Read**: Unauthenticated client requests `get(/studyPlans/plan_1)` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create(/studyPlans/plan_2)` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Plan Create**: User A sets `ownerId: "user_B"` in `create(/studyPlans/plan_3)` -> `PERMISSION_DENIED`.
4. **Cross-Tenant List Scraping**: User A runs `list(/studyPlans)` without `where('ownerId', '==', userA)` -> `PERMISSION_DENIED`.
5. **PII Leak Attempt**: User A reads `get(/users/user_B)` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: User A creates or updates a `StudyPlan` with an extra key `isPro: true` -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: User A creates `/studyPlans/nonexistent/topics/t1` -> `PERMISSION_DENIED`.
8. **Cross-Tenant Subcollection Hijack**: User A creates `/studyPlans/userB_plan/sessions/s1` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: User A writes to `/studyPlans/invalid$id!123` or a 500-char ID -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User A passes a backdated `createdAt` timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: User A updates `StudyTopic.mastery` to `"hacked_status"` or a 1MB string -> `PERMISSION_DENIED`.
12. **Terminal State Bypass on Completed Quiz**: User A attempts to update `score` on a `StudyQuiz` already marked `status: "completed"` -> `PERMISSION_DENIED`.
