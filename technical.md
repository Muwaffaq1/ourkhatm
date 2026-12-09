# **OurKhatm**

## **Technical Implementation Specification**

**Version:** 1.0  
**Status:** Proposed implementation  
**Product:** OurKhatm  
**Platform:** Responsive web application  
**Architecture:** Full-stack web application with managed backend services

---

# **1\. Technical Overview**

## **1.1 Architecture Goals**

The technical architecture must support the following:

1. Frictionless participation without mandatory account registration.  
2. Creation and management of private Qur'an reading circles.  
3. Reliable assignment of the 30 juz without duplicate claims.  
4. Real-time progress updates across all circle participants.  
5. Secure access to circles and participant actions.  
6. Persistent participant identity across browser sessions.  
7. A foundation that supports future product expansion.

The MVP should avoid unnecessary infrastructure complexity. We should use managed services wherever possible and concentrate engineering effort on the core product experience.

## **1.2 Recommended Technology Stack**

| Layer | Technology | Purpose |
| ----- | ----- | ----- |
| Framework | Next.js | Application framework |
| Language | TypeScript | Type safety |
| UI | React | Component-based interface |
| Styling | Tailwind CSS | Styling system |
| Components | shadcn/ui | Reusable UI primitives |
| Backend | Supabase | Backend infrastructure |
| Database | PostgreSQL | Persistent application data |
| Authentication | Supabase Auth | Anonymous participant identities |
| Realtime | Supabase Realtime | Live circle updates |
| Server logic | Next.js Server Actions / Route Handlers | Secure application operations |
| Validation | Zod | Input validation |
| Forms | React Hook Form | Form management |
| Hosting | Cloudflare or Vercel | Application deployment |
| Version control | GitHub | Source code management |

### **Why this stack?**

Next.js provides a unified frontend and backend environment.

Supabase provides PostgreSQL, authentication, database access, realtime subscriptions and managed infrastructure without requiring us to build these systems independently.

TypeScript helps prevent common implementation errors, particularly around database entities, participant permissions and application state.

Tailwind CSS and shadcn/ui provide a good foundation for building a consistent design system quickly.

---

# **2\. System Architecture**

## **2.1 High-Level Architecture**

The application will consist of five main layers.

### **Layer 1: Presentation Layer**

The Next.js frontend.

Responsibilities:

* Render pages and components.  
* Handle user interactions.  
* Display circle information.  
* Display the 30-juz grid.  
* Show progress indicators.  
* Manage local UI state.  
* Subscribe to realtime updates.

### **Layer 2: Application Layer**

Next.js Server Actions and Route Handlers.

Responsibilities:

* Create circles.  
* Join circles.  
* Claim juz.  
* Complete juz.  
* Release assignments.  
* Manage circle membership.  
* Validate permissions.  
* Generate invitation links.

Critical operations must be validated server-side.

### **Layer 3: Authentication Layer**

Supabase Auth.

Responsibilities:

* Create anonymous participant identities.  
* Maintain authenticated sessions.  
* Associate actions with participant identities.  
* Protect access to participant-specific information.

### **Layer 4: Database Layer**

Supabase PostgreSQL.

Responsibilities:

* Store circles.  
* Store participants.  
* Store juz assignments.  
* Store activity records.  
* Enforce database constraints.  
* Maintain relational integrity.

### **Layer 5: Realtime Layer**

Supabase Realtime.

Responsibilities:

* Broadcast juz assignment changes.  
* Broadcast completion updates.  
* Update circle progress.  
* Reflect participant activity without manual refreshes.

## **2.2 Architecture Flow**

The expected flow for a participant claiming a juz:

1. Participant selects an available juz.  
2. Frontend sends the request to a server endpoint.  
3. Server validates the participant's session.  
4. Server verifies circle membership.  
5. Database checks whether the juz is still available.  
6. Database transaction assigns the juz.  
7. Database records the activity.  
8. Realtime event is broadcast.  
9. Other participants see the updated grid.

The database, not the frontend, must be the final authority on whether a juz is available.

---

# **3\. Authentication and Identity Architecture**

This is one of the most important technical decisions in OurKhatm.

The product should not force users to register before joining a circle.

However, we still need to identify participants securely so that someone cannot claim another person's juz or modify their progress.

## **3.1 Recommended Approach: Supabase Anonymous Authentication**

When a visitor chooses to join a circle:

1. Check whether the visitor already has an authenticated Supabase session.  
2. If they do, use their existing identity.  
3. Otherwise, initiate anonymous sign-in.  
4. Create a participant record associated with their Supabase user ID.  
5. Store their display name.  
6. Associate their participation with the current circle.

The participant does not need to enter an email address or password.

Supabase creates an internal authentication identity for the anonymous participant.

The participant's identity is therefore separate from their display name.

This is important because display names are not unique and must never be used as authentication credentials.

## **3.2 Session Persistence**

Supabase Auth should maintain the participant's session using secure session handling.

The application should restore the session when the participant returns.

A participant should not need to re-enter their name every time they visit their circle.

For production:

* Use secure cookies for session persistence.  
* Use HTTP-only cookies where appropriate.  
* Use HTTPS.  
* Refresh sessions securely.  
* Never expose service-role credentials in frontend code.

## **3.3 Participant Recovery**

Anonymous authentication has an important limitation: an anonymous user cannot automatically recover their identity on a completely different device.

For the MVP, implement a participant recovery mechanism.

Recommended approach:

* Generate a high-entropy recovery token.  
* Associate it with the participant record.  
* Store only its hash in the database.  
* Allow the participant to copy or save their recovery code.  
* Provide a recovery screen where the participant can restore their session.

The recovery flow must be implemented through a secure server-side process. Never expose the participant's internal Supabase user ID as a recovery credential.

In a later version, participants can optionally attach an email address to their identity.

## **3.4 Identity Rules**

* A participant can have only one membership per circle.  
* A participant can belong to multiple circles.  
* A participant's display name can be different in different circles.  
* A participant cannot impersonate another participant by entering their name.  
* A participant cannot access another participant's private session.  
* Organisers must be authenticated participants with the organiser role.

---

# **4\. Database Architecture**

Use PostgreSQL as the primary database.

The database should be relational, with clear ownership relationships and constraints.

The core database entities are:

1. Profiles  
2. Circles  
3. Circle Members  
4. Juz Assignments  
5. Circle Activities  
6. Participant Recovery Tokens

## **4.1 Profiles Table**

Stores information associated with an authenticated Supabase user.

**Table:** profiles

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | References auth.users |
| created\_at | TIMESTAMPTZ | Creation timestamp |
| updated\_at | TIMESTAMPTZ | Last update |

This table should contain minimal global information.

Display names should primarily live in circle\_members because participants may want different names in different circles.

## **4.2 Circles Table**

**Table:** circles

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | Primary key |
| name | TEXT | Circle name |
| description | TEXT | Optional description |
| invite\_code | TEXT | Unique invitation identifier |
| created\_by | UUID | Creator's auth user ID |
| target\_date | DATE | Optional completion target |
| visibility | TEXT | private / public |
| status | TEXT | active / completed / archived |
| created\_at | TIMESTAMPTZ | Creation timestamp |
| updated\_at | TIMESTAMPTZ | Last update |
| completed\_at | TIMESTAMPTZ | Completion timestamp |

Constraints:

* Circle name is required.  
* Invitation code must be unique.  
* Status must use an approved value.  
* Target date is optional.  
* Every circle must have a creator.

For the MVP, private should be the default visibility.

Public discovery should remain disabled until implemented.

## **4.3 Circle Members Table**

**Table:** circle\_members

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | Primary key |
| circle\_id | UUID | References circles |
| user\_id | UUID | References auth.users |
| display\_name | TEXT | Participant's name |
| role | TEXT | organiser / participant |
| joined\_at | TIMESTAMPTZ | Join timestamp |
| last\_active\_at | TIMESTAMPTZ | Last activity |
| status | TEXT | active / removed |

Constraints:

* A user can only have one membership per circle.  
* A membership must reference an existing circle.  
* A participant must have a display name.  
* Role must be organiser or participant.

Unique constraint:

`UNIQUE(circle_id, user_id)`

This prevents duplicate memberships.

## **4.4 Juz Assignments Table**

**Table:** juz\_assignments

Every circle must have exactly 30 juz assignment records.

Rather than creating an assignment record only when someone claims a juz, initialise all 30 records when a circle is created.

This makes it easier to represent available, in-progress and completed states.

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | Primary key |
| circle\_id | UUID | References circles |
| juz\_number | SMALLINT | Number between 1 and 30 |
| participant\_id | UUID | Nullable membership reference |
| status | TEXT | available / in\_progress / completed |
| claimed\_at | TIMESTAMPTZ | Claim timestamp |
| completed\_at | TIMESTAMPTZ | Completion timestamp |
| updated\_at | TIMESTAMPTZ | Last update |

Constraints:

* Juz number must be between 1 and 30\.  
* A circle cannot have duplicate juz numbers.  
* An available juz must not have an assigned participant.  
* An in-progress or completed juz must have an assigned participant.  
* A completed juz must have a completion timestamp.

Unique constraint:

`UNIQUE(circle_id, juz_number)`

This ensures that each circle has only one record for each juz.

## **4.5 Circle Activities Table**

**Table:** circle\_activities

Records important events in a circle.

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | Primary key |
| circle\_id | UUID | References circles |
| actor\_id | UUID | References circle member |
| activity\_type | TEXT | Activity category |
| juz\_number | SMALLINT | Optional related juz |
| metadata | JSONB | Additional event details |
| created\_at | TIMESTAMPTZ | Event timestamp |

Supported event types:

* circle\_created  
* participant\_joined  
* juz\_claimed  
* juz\_completed  
* juz\_released  
* juz\_reassigned  
* circle\_completed

The activity feed should be generated from these records.

Do not rely on frontend-generated activity messages as the source of truth.

## **4.6 Participant Recovery Tokens Table**

**Table:** participant\_recovery\_tokens

| Column | Type | Description |
| ----- | ----- | ----- |
| id | UUID | Primary key |
| user\_id | UUID | References auth.users |
| token\_hash | TEXT | Hashed recovery token |
| created\_at | TIMESTAMPTZ | Creation date |
| expires\_at | TIMESTAMPTZ | Expiration date |
| used\_at | TIMESTAMPTZ | Optional usage timestamp |

Recovery tokens must be random, high entropy, single-use and securely stored.

Never store plaintext recovery tokens.

---

# **5\. Database Relationships**

The relationships should be structured as follows:

* One authenticated user can have many circle memberships.  
* One circle can have many participants.  
* One circle has exactly 30 juz assignment records.  
* One participant can own multiple juz assignments within a circle.  
* One circle can have many activity records.  
* One participant can generate many activity records.

Conceptual relationship:

Profiles → Circle Members → Circles → Juz Assignments

Circle Activities reference both the circle and the participant responsible for an event.

The database should enforce foreign keys and appropriate deletion behaviour.

---

# **6\. Core Backend Operations**

All critical operations should be implemented as secure backend operations.

The following operations define the MVP API.

## **6.1 Create Circle**

**Endpoint:** `POST /api/circles`

Input:

* name  
* description  
* target\_date  
* visibility

Process:

1. Authenticate the creator.  
2. Validate the input.  
3. Generate a unique invitation code.  
4. Create the circle.  
5. Create the organiser membership.  
6. Initialise all 30 juz as available.  
7. Record circle\_created activity.  
8. Return the circle details and invitation URL.

All related creation operations should happen within one database transaction.

Expected response:

* circle\_id  
* circle\_name  
* invite\_url  
* status  
* participant\_role

## **6.2 Get Circle Details**

**Endpoint:** `GET /api/circles/[invite_code]`

Returns:

* Circle information.  
* Completion target.  
* Circle status.  
* Total participants.  
* Completed juz count.  
* In-progress juz count.  
* Available juz count.  
* Juz assignments.  
* Current participant's membership details, if applicable.

Private circle details should only be accessible through a valid invitation and appropriate access rules.

## **6.3 Join Circle**

**Endpoint:** `POST /api/circles/[invite_code]/join`

Input:

* display\_name

Process:

1. Authenticate the visitor using an existing or newly created anonymous session.  
2. Verify the invitation code.  
3. Verify the circle is joinable.  
4. Check whether the user already belongs to the circle.  
5. Create a membership if one does not exist.  
6. Record participant\_joined activity.  
7. Return the circle dashboard data.

If the participant already belongs to the circle, return their existing membership rather than creating another.

## **6.4 Claim Juz**

**Endpoint:** `POST /api/circles/[circle_id]/juz/[juz_number]/claim`

Input:

* circle\_id  
* juz\_number

Process:

1. Authenticate the participant.  
2. Verify active membership.  
3. Verify that the circle is active.  
4. Verify that the juz number is valid.  
5. Check that the juz is available.  
6. Assign the juz to the participant.  
7. Change status to in\_progress.  
8. Record claimed\_at.  
9. Record juz\_claimed activity.  
10. Return the updated assignment.

The database operation must be atomic.

Two participants attempting to claim the same juz simultaneously must never both succeed.

## **6.5 Complete Juz**

**Endpoint:** `POST /api/circles/[circle_id]/juz/[juz_number]/complete`

Process:

1. Authenticate the participant.  
2. Verify active membership.  
3. Confirm the participant owns the assignment.  
4. Confirm the juz is currently in\_progress.  
5. Update status to completed.  
6. Record completed\_at.  
7. Record juz\_completed activity.  
8. Recalculate circle completion.  
9. If all 30 juz are completed, mark the circle completed.  
10. Return the updated circle state.

A participant must not be able to complete another participant's juz.

## **6.6 Release Juz**

**Endpoint:** `POST /api/circles/[circle_id]/juz/[juz_number]/release`

Process:

1. Authenticate the participant.  
2. Verify ownership of the assignment.  
3. Confirm that the assignment is in\_progress.  
4. Change status to available.  
5. Clear participant\_id and claimed\_at.  
6. Record juz\_released activity.  
7. Return the updated assignment.

Completed assignments cannot be released through the normal participant flow.

## **6.7 Send Nudge**

**Endpoint:** `POST /api/circles/[circle_id]/members/[member_id]/nudge`

Process:

1. Authenticate the organiser.  
2. Verify organiser permissions.  
3. Verify the recipient is an active circle member.  
4. Validate the message.  
5. Create the reminder.  
6. Deliver the reminder through the supported notification channel.

For the MVP, this operation can initially be implemented as an in-app reminder.

---

# **7\. Transaction and Concurrency Requirements**

The juz assignment mechanism requires special attention.

Imagine two participants selecting Juz 12 at exactly the same time.

The frontend may show Juz 12 as available to both participants before either request reaches the backend.

The database must resolve this situation.

## **Recommended Implementation**

Use PostgreSQL transactions or a database function to:

1. Lock the relevant juz assignment record.  
2. Check its current status.  
3. Verify participant membership.  
4. Update the assignment.  
5. Record the activity.  
6. Commit the transaction.

If the juz is no longer available, return a controlled error.

Example:

`JUZZ_ALREADY_CLAIMED`

The frontend should then refresh the relevant assignment and display:

"This juz has just been claimed. Please choose another available portion."

The same transactional approach should be applied to completion and release operations.

---

# **8\. Row Level Security (RLS)**

Supabase Row Level Security must be enabled on every application table containing private or user-specific data.

RLS should not be treated as an optional security improvement.

It is a core part of the implementation.

## **8.1 General Rules**

* Only authenticated participants can perform membership actions.  
* Only active members can access private circle information.  
* Participants can only manage their own assignments.  
* Organisers have additional management permissions.  
* Removed members cannot continue modifying circle data.  
* Public circle access must follow an explicit public-access policy.

## **8.2 Critical Security Decision**

Do not allow participants to directly update the status or participant\_id columns of juz\_assignments through unrestricted client-side database queries.

Instead, route critical mutations through controlled PostgreSQL functions or server-side operations.

This prevents participants from bypassing application rules.

Use the Supabase service role only in trusted server environments and never expose it to the browser.

---

# **9\. Realtime Architecture**

Realtime updates are essential to the shared experience.

Participants should not have to refresh the page whenever someone claims or completes a juz.

## **9.1 Events to Subscribe To**

The circle dashboard should subscribe to changes in:

* juz\_assignments  
* circle\_members  
* circle\_activities  
* circles

## **9.2 Example Scenario**

Amina opens the Family Khatm dashboard.

Yusuf is also viewing the same circle.

Yusuf claims Juz 8\.

The following should happen:

1. Yusuf's claim is processed successfully.  
2. PostgreSQL updates the assignment.  
3. Supabase Realtime broadcasts the permitted change.  
4. Amina's dashboard receives the update.  
5. Juz 8 changes from Available to In Progress.  
6. Yusuf's name appears on the tile.  
7. The activity feed updates.  
8. Circle progress and availability counts are refreshed.

## **9.3 Realtime Security**

Realtime subscriptions must respect the same privacy requirements as database access.

Participants should only receive events for circles they are authorised to access.

If realtime connectivity is lost, the frontend should fall back to refetching the current circle state.

---

# **10\. Progress Calculation**

Circle progress should be calculated from the database records.

Never maintain an independently editable progress percentage.

## **10.1 Calculation**

Total juz:

30

Completed juz:

Count of records where status \= completed.

In-progress juz:

Count of records where status \= in\_progress.

Available juz:

Count of records where status \= available.

Completion percentage:

`(completed_juz / 30) * 100`

Example:

* Completed: 18  
* In progress: 7  
* Available: 5

Completion percentage:

60%

The interface should display:

**18 of 30 juz completed**

**60% complete**

The completion percentage should only reflect completed juz.

Claiming a juz must not increase completion progress.

## **10.2 Circle Completion**

When the number of completed juz reaches 30:

* Update circles.status to completed.  
* Record circles.completed\_at.  
* Record circle\_completed activity.  
* Trigger the completion experience.

This operation must be idempotent so that concurrent requests cannot create duplicate completion events.

---

# **11\. Frontend Architecture**

Use Next.js App Router.

The application should be organised by feature rather than putting every component into a single shared directory.

## **11.1 Suggested Project Structure**

```
ourkhatm/
│
├── app/
│   ├── (marketing)/
│   │   └── page.tsx
│   │
│   ├── (application)/
│   │   ├── circles/
│   │   │   └── page.tsx
│   │   │
│   │   └── circle/
│   │       └── [inviteCode]/
│   │           └── page.tsx
│   │
│   ├── create/
│   │   └── page.tsx
│   │
│   ├── join/
│   │   └── [inviteCode]/
│   │       └── page.tsx
│   │
│   ├── api/
│   │   ├── circles/
│   │   └── participants/
│   │
│   ├── layout.tsx
│   └── globals.css
│
├── components/
│   ├── ui/
│   ├── layout/
│   ├── circle/
│   ├── juz/
│   ├── participant/
│   └── completion/
│
├── features/
│   ├── authentication/
│   ├── circles/
│   ├── participants/
│   ├── assignments/
│   ├── activities/
│   └── reminders/
│
├── lib/
│   ├── supabase/
│   ├── validations/
│   ├── utils/
│   └── constants/
│
├── hooks/
│   ├── use-circle.ts
│   ├── use-circle-realtime.ts
│   └── use-participant.ts
│
├── types/
│   ├── database.ts
│   └── application.ts
│
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed.sql
│
├── public/
│   └── assets/
│
└── package.json
```

This structure is a starting point. It can evolve as the application grows.

## **11.2 Component Architecture**

### **Shared Components**

* Button  
* Input  
* Dialog  
* Toast  
* ProgressBar  
* Avatar  
* Badge  
* Dropdown  
* ConfirmationDialog

### **Circle Components**

* CircleHeader  
* CircleProgress  
* CircleMembers  
* CircleActivity  
* CircleSettings  
* CircleInviteCard

### **Juz Components**

* JuzGrid  
* JuzTile  
* JuzStatus  
* JuzAssignmentDialog  
* JuzCompletionDialog  
* JuzReleaseDialog

### **Completion Components**

* CompletionCelebration  
* CompletionSummary  
* KhatmDua  
* ShareCompletion

Components should remain reusable and should not independently implement database permissions or business rules.

---

# **12\. Main Application Routes**

| Route | Purpose | Access |
| ----- | ----- | ----- |
| `/` | Landing page | Public |
| `/create` | Create a circle | Authenticated session |
| `/join/[code]` | Circle invitation preview | Public preview |
| `/circle/[code]` | Circle dashboard | Active members |
| `/circles` | Participant's circles | Authenticated session |
| `/circle/[code]/settings` | Circle settings | Organiser |
| `/circle/[code]/complete` | Completion experience | Circle members |
| `/recover` | Participant recovery | Public recovery flow |

The actual implementation should ensure that public invitation previews do not expose private participant data.

---

# **13\. Application State Management**

Use a combination of server data fetching and lightweight client state.

Avoid introducing a large global state management library unless the application genuinely requires it.

## **Recommended Approach**

* Server Components for initial page data.  
* Client Components for interactive elements.  
* Supabase Realtime for live updates.  
* React state for local UI interactions.  
* React Hook Form for forms.  
* Zod for validation.

### **Example**

When a participant claims a juz:

* The frontend sends the request.  
* The server validates and processes it.  
* The database returns the updated assignment.  
* The client updates its displayed state.  
* Realtime updates other connected participants.

Do not allow optimistic UI updates to permanently represent a claim before the database confirms it.

---

# **14\. Error Handling**

Every backend operation should return predictable errors.

Suggested error codes:

| Error | Meaning |
| ----- | ----- |
| `INVALID_INVITE_CODE` | Invitation does not exist |
| `CIRCLE_NOT_FOUND` | Circle cannot be found |
| `CIRCLE_COMPLETED` | Circle is no longer accepting assignments |
| `NOT_A_MEMBER` | User is not an active participant |
| `ALREADY_A_MEMBER` | Participant already belongs to circle |
| `JUZZ_ALREADY_CLAIMED` | Another participant claimed the juz |
| `JUZZ_NOT_FOUND` | Invalid juz number |
| `NOT_ASSIGNMENT_OWNER` | Participant does not own the juz |
| `JUZZ_ALREADY_COMPLETED` | Juz is already completed |
| `INVALID_PERMISSION` | User lacks the required permission |
| `SESSION_EXPIRED` | Participant session has expired |

The frontend should translate these into understandable messages.

Never expose raw database errors or sensitive internal details to participants.

---

# **15\. Performance and Scalability**

The MVP should be able to support multiple circles and hundreds of concurrent participants without requiring custom infrastructure.

## **Recommendations**

* Index circles.invite\_code.  
* Index circle\_members.circle\_id.  
* Index circle\_members.user\_id.  
* Index juz\_assignments.circle\_id.  
* Index circle\_activities.circle\_id and created\_at.  
* Fetch only the information required by each screen.  
* Paginate activity feeds.  
* Use realtime subscriptions selectively.  
* Avoid repeatedly fetching the entire database.  
* Use database constraints to preserve consistency.

The 30-juz grid is a small dataset. There is no need for complex caching or specialised infrastructure at this stage.

---

# **16\. Testing Strategy**

Testing should cover the critical user journeys and security rules.

## **16.1 Unit Tests**

Test:

* Progress calculations.  
* Circle completion conditions.  
* Input validation.  
* Juz number validation.  
* Participant permission checks.  
* Date validation.

## **16.2 Integration Tests**

Test:

* Circle creation.  
* Circle membership.  
* Anonymous authentication.  
* Juz claiming.  
* Juz completion.  
* Juz release.  
* Activity creation.  
* Circle completion.

## **16.3 Concurrency Tests**

Simulate two participants claiming the same juz simultaneously.

Expected result:

Exactly one claim succeeds.

Also test concurrent completion requests to ensure the circle is only marked completed once.

## **16.4 End-to-End Tests**

Use Playwright to test complete journeys.

### **Test A: Creating a Circle**

* Visit landing page.  
* Select Start a Khatm.  
* Enter circle information.  
* Submit.  
* Verify circle creation.  
* Verify 30 available juz.  
* Verify invitation link.

### **Test B: Joining a Circle**

* Open invitation link in another browser context.  
* Join with a display name.  
* Verify membership.  
* Verify participant appears in dashboard.

### **Test C: Claiming a Juz**

* Select an available juz.  
* Confirm assignment.  
* Verify tile changes to In Progress.  
* Verify participant name appears.

### **Test D: Completing a Juz**

* Select an assigned juz.  
* Mark as completed.  
* Verify status update.  
* Verify progress calculation.

### **Test E: Completing the Khatm**

* Complete all remaining juz.  
* Verify circle status changes.  
* Verify completion experience appears.  
* Verify completion event is recorded once.

### **Test F: Permission Enforcement**

* Attempt to complete another participant's juz.  
* Attempt to modify a circle without membership.  
* Attempt to claim an already assigned juz.  
* Verify all unauthorised operations fail.

---

# **17\. Deployment and Environment Configuration**

## **Development Environment**

* Local Next.js application.  
* Supabase development project.  
* Local database migrations.  
* Development environment variables.

## **Production Environment**

* Production hosting.  
* Production Supabase project.  
* Production database.  
* HTTPS.  
* Secure authentication configuration.  
* Error monitoring.  
* Database backups.

## **Environment Variables**

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

SUPABASE_SERVICE_ROLE_KEY=

NEXT_PUBLIC_APP_URL=
```

The service-role key must only be available to server-side code.

Use separate development and production credentials.

Never commit `.env` files or secrets to GitHub.

---

# **18\. Development Milestones**

Development should happen in manageable phases.

## **Milestone 1: Foundation**

Deliverables:

* Next.js project setup.  
* TypeScript configuration.  
* Tailwind CSS.  
* shadcn/ui.  
* Supabase project connection.  
* Database migrations.  
* Authentication foundation.  
* Initial application layout.

**Definition of done:** Application runs locally and connects successfully to Supabase.

## **Milestone 2: Circle Management**

Deliverables:

* Circle creation.  
* Circle database records.  
* Organiser membership.  
* Invitation code generation.  
* Circle preview.  
* Circle joining.  
* Participant sessions.

**Definition of done:** An organiser can create a circle and another person can join through its invitation link.

## **Milestone 3: Juz Assignment Engine**

Deliverables:

* Initialise 30 juz per circle.  
* Display the 30-juz grid.  
* Claim assignments.  
* Release assignments.  
* Complete assignments.  
* Database transaction logic.  
* Permission enforcement.

**Definition of done:** Multiple participants can reliably claim and complete different juz without conflicting assignments.

## **Milestone 4: Circle Dashboard**

Deliverables:

* Circle information.  
* Progress calculations.  
* Participant list.  
* Juz states.  
* Activity feed.  
* Personal contribution.  
* Realtime updates.

**Definition of done:** All circle participants can see accurate collective progress without manually refreshing.

## **Milestone 5: Completion Experience**

Deliverables:

* Circle completion detection.  
* Completion celebration.  
* Khatm summary.  
* Dua experience.  
* Shareable completion summary.

**Definition of done:** A circle that completes all 30 juz receives the correct completion experience.

## **Milestone 6: Quality Assurance and Launch**

Deliverables:

* Responsive testing.  
* Security testing.  
* RLS verification.  
* End-to-end tests.  
* Error handling.  
* Production deployment.  
* Monitoring.

**Definition of done:** All critical acceptance criteria pass and the application is ready for real users.

---

# **19\. Important Technical Decisions**

The following decisions should be treated as the baseline implementation unless changed deliberately.

| Decision | Selected approach |
| ----- | ----- |
| Frontend framework | Next.js |
| Programming language | TypeScript |
| Backend | Supabase |
| Database | PostgreSQL |
| Participant authentication | Supabase anonymous auth |
| Participant recovery | Secure recovery token |
| Circle access | Invitation link |
| Juz management | 30 pre-created assignment records |
| Assignment concurrency | PostgreSQL transactions |
| Realtime updates | Supabase Realtime |
| Permissions | RLS \+ server-side validation |
| UI styling | Tailwind CSS |
| Component library | shadcn/ui |
| Deployment | Cloudflare or Vercel |
| Testing | Vitest \+ Playwright |

---

# **20\. Future Architecture Considerations**

The architecture should leave room for future features without implementing them prematurely.

### **Optional User Accounts**

Allow anonymous participants to upgrade their identities by attaching an email address or another supported authentication method.

### **Qur'an Reader**

Introduce an independently maintained Qur'an content module.

Keep the reader separate from circle assignment logic.

### **Notifications**

Introduce an asynchronous notification system for reminders and circle updates.

### **Recurring Circles**

Add a recurring schedule model that can generate new khatm instances without overwriting historical completion data.

### **Multiple Languages**

Introduce localisation support and right-to-left layouts.

### **Community Management**

Introduce additional roles such as community administrator and moderator.

---

# **21\. Final Engineering Principles**

The following principles should guide implementation:

1. Database consistency takes priority over frontend convenience.  
2. No participant action should bypass server-side permission checks.  
3. Anonymous participation must not mean insecure participation.  
4. Every circle must have exactly 30 juz records.  
5. Every juz can have only one active participant assignment.  
6. Circle progress must always be derived from actual assignment records.  
7. Realtime updates must not compromise privacy.  
8. All important changes must be recorded.  
9. Critical database operations must be transactional.  
10. The MVP must remain focused on collective Qur'an completion.

## **Final Technical Definition**

OurKhatm will be a mobile-first, full-stack web application built with Next.js, TypeScript and Supabase.

It will use anonymous authentication to make participation accessible without conventional registration, PostgreSQL to manage circles and juz assignments, and Supabase Realtime to synchronise group progress.

The core system will allow people to create private reading circles, invite others through unique links, claim portions of the Qur'an, track collective progress and celebrate completing all 30 juz together.

**The central engineering priority is reliability, simplicity and trust.**

The product should make organising a shared khatm feel effortless, even when the underlying system is handling multiple participants, simultaneous actions and complex permission rules.

**OurKhatm — Complete the Qur'an, together.**

