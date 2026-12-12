DEV TOOLBOX

Project Decisions & Technical Requirements

Document Type: Project Foundation & Architecture Reference
Status: Initial decisions established
Last Updated: December 12, 2026

---

1. Purpose of This Document

This document records the decisions made for the DEV TOOLBOX platform.

Its purpose is to:

- Maintain consistency throughout development.
- Prevent repeated discussions about already-approved decisions.
- Prevent unnecessary code modifications.
- Establish clear payment and feature-access rules.
- Guide future developers and AI coding assistants.
- Ensure the application follows the agreed architecture.

IMPORTANT: This document is the reference point for the decisions recorded below. Future implementation must follow these requirements unless an authorized project decision explicitly changes them.

2. Platform Overview

DEV TOOLBOX is a technology-focused platform designed to provide clients with access to technical tools and services.

One of its core services is the AI Coach.

The AI Coach helps clients with:

- Technical troubleshooting.
- Answering technology-related questions.
- Diagnosing technical problems.
- Providing practical solutions.
- Guiding clients through technical procedures.

3. Payment Architecture

3.1 Hybrid Billing Model

DEV TOOLBOX will use a hybrid billing architecture.

The platform will combine:

1. Coin-based payments.
2. Tier-based feature access.

These two mechanisms must work together.

Coins are used for applicable paid services and sessions, while subscription tiers determine which platform features a client is authorized to access.

3.2 AI Coach Initial Session

The initial AI Coach session will have the following pricing:

Service| Duration| Price
AI Coach session| 1 hour| 40 coins

This establishes the initial one-hour AI Coach session price.

3.3 Subscription Tiers

The platform will have three primary access tiers:

Tier| Agreed coin figure
Standard| 40 coins
Premium| 90 coins
Pro| 160 coins

These figures are recorded as agreed during the initial pricing discussion. Their exact commercial interpretation (subscription price, coin allocation, or usage allowance) must be confirmed before payment implementation.

4. Subscription and Feature Access Architecture

This is one of the most important requirements of DEV TOOLBOX.

The platform must implement strict tier-based access control.

4.1 Standard Tier

Standard clients must only access features classified as Standard.

They must not access:

- Premium features.
- Pro features.
- Restricted services belonging to higher tiers.

4.2 Premium Tier

Premium clients must have access to:

- All Standard features.
- All Premium features.

They must not access Pro-exclusive features.

4.3 Pro Tier

Pro clients must have access to:

- All Standard features.
- All Premium features.
- All Pro-exclusive features.

Pro is the highest access level.

4.4 Access Control Matrix

Feature classification| Standard| Premium| Pro
Standard| YES| YES| YES
Premium| NO| YES| YES
Pro| NO| NO| YES

This matrix is mandatory for all future feature development.

5. Security and Database Enforcement

Feature restrictions must not depend exclusively on the frontend.

Hiding buttons, disabling links, or displaying upgrade messages is not sufficient security.

The application must enforce access restrictions at three levels:

A. Frontend

- Display only authorized features where appropriate.
- Clearly identify restricted features.
- Display upgrade information when necessary.
- Prevent unauthorized navigation through the normal interface.

B. Backend

- Verify the authenticated user's active subscription tier.
- Verify authorization before executing protected operations.
- Reject unauthorized requests.
- Never trust a subscription tier supplied by the browser.

C. Database

- Store subscription information securely.
- Maintain reliable user-to-subscription relationships.
- Apply appropriate Row Level Security (RLS) policies.
- Prevent users from modifying their own access level.
- Protect paid features and sensitive records against unauthorized access.

Critical requirement: A Standard user must not gain Premium or Pro access by modifying JavaScript, HTML, browser storage, URLs, or API requests.

6. AI Coach Product Definition

6.1 Main Purpose

The AI Coach is a technical support assistant.

Its primary responsibility is helping clients understand and solve technical problems.

It is not being designed primarily as a general-purpose conversational chatbot.

6.2 Core Functions

The AI Coach should support:

1. Technical question answering.
2. Technical troubleshooting.
3. Problem diagnosis.
4. Step-by-step technical guidance.
5. Practical recommendations and solutions.

6.3 Billing Relationship

The AI Coach will operate within the hybrid billing architecture.

The initial one-hour session costs 40 coins.

Ongoing access and additional capabilities will be governed by the platform's tier-based access architecture and applicable coin charges.

7. Non-Negotiable Development Rules

All future DEV TOOLBOX development must respect these rules:

1. Do not change previously approved payment decisions without authorization.
2. Do not introduce additional subscription tiers without approval.
3. Do not allow lower-tier clients to access higher-tier features.
4. Do not implement frontend-only subscription security.
5. Do not assume that hiding a feature means securing it.
6. Do not modify existing working functionality unnecessarily.
7. Research existing database tables before creating new ones.
8. Reuse existing database structures where appropriate.
9. Ensure frontend, backend, and database implementations agree.
10. Do not make major architectural changes without reviewing their impact first.

8. Change Management

This document is the project's initial decision record.

Any future change to the following must be explicitly reviewed:

- Payment model.
- Coin pricing.
- Subscription tier names.
- Subscription pricing and allowances.
- Feature allocation.
- AI Coach billing.
- Backend authorization.
- Database access policies.

When an approved change is made, update this document so that the latest version remains the authoritative reference.

9. Implementation Status

The following decisions have been established:

Item| Status
Hybrid billing model| Agreed
AI Coach purpose| Agreed
Initial one-hour session price| 40 coins
Three-tier access architecture| Agreed
Standard access restrictions| Agreed
Premium access restrictions| Agreed
Pro full access| Agreed
Server-side enforcement| Mandatory
Database enforcement| Mandatory
Exact commercial meaning of tier coin figures| Pending confirmation
Detailed feature allocation per tier| Pending
Final database implementation| Pending
Payment gateway integration| Pending

10. Final Project Principle

DEV TOOLBOX must be developed on a stable foundation.

Payment, subscriptions, permissions, and feature access must be designed together rather than independently.

The objective is to avoid repeated restructuring, prevent unauthorized access, protect client payments, and ensure that future features integrate into the established architecture.

Development principle: Decide the foundation first. Implement once. Test thoroughly. Avoid unnecessary rebuilding.

---

END OF DOCUMENT

Project: DEV TOOLBOX
Document: Project Decisions & Technical Requirements
Version: 1.0
