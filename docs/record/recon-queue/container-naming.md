---
unit: recon-container-naming
out: docs/record/container-naming-recon-2026-0920.md
---
You are the `recon` unit. Read .claude/agents/recon.md FIRST and follow its contract: primary sources only, output to the declared repo file and never /tmp, a mandatory "what I could not establish" section, verbatim quotes for definitions.

QUESTION: What mechanisms let a running concept keep a STABLE NAME while the body instance carrying it is replaced — and do containers give this for free?

Context you must read first so the recon is grounded, not generic: docs/record/reference-cases/beat-lift-2026-0920.md (a concept moved from a codespace to AWS Lambda) and CONTEXT.md's entries for "Transposition continuity", "Attachment point" and "Sourcing posture". The live problem: an AWS Lambda cannot be renamed, so a function whose job changed now carries a misleading name, and the alternative — create-and-delete — is a transposition that risks the concept's continuity for a cosmetic gain. Anak's point is that tolerating this becomes a habit whose semantic cost compounds over time on communication alignment.

Cover, each traced to a primary source:

1. INDIRECTION MECHANISMS that decouple a stable name from a changing instance. AWS Lambda aliases and versions (what an alias actually is, and what it cannot do — can it survive a function delete?); ECS service names vs task definition revisions; DNS/Route53 as the classic indirection; container image tags vs digests (a tag is a mutable pointer, a digest is not — get the exact semantics from the OCI distribution spec); Kubernetes Service/Deployment naming and how a rollout preserves the Service name.

2. INFRASTRUCTURE-AS-CODE and logical-vs-physical naming. Terraform's resource address vs the provider's physical name; CloudFormation/CDK logical IDs and what triggers a replacement; whether a rename in IaC is a destroy-and-create and how each tool signals that BEFORE it happens. This is the heart of the question: does IaC give you a stable logical name whose physical instantiation can change without the concept dying?

3. DOCKER / OCI SPECIFICALLY. Does a container give name stability natively, or only move the problem to the registry? What is the actual relationship between image name, tag, digest, and a running container's name? Is "the template" Anak is reaching for a Dockerfile, an image tag, or a compose/service definition?

4. WHAT THE PRACTICES ARE CALLED. Blue-green, canary, rolling update, immutable infrastructure, and specifically anything named for preserving IDENTITY across replacement. If there is an established term for "the name stays while the instance changes", find it and quote its source.

5. THE COST SIDE. Where each mechanism adds operational burden — an extra layer to maintain, a registry to run, a state file to keep. Name it, because Anak's framing is explicitly cost analysis between semantic correctness now and compounding confusion later.

Then a section marked as YOUR ANALYSIS, quotation-free: which mechanism fits Karant's actual case — a handful of small scheduled jobs on AWS, no container runtime today, no IaC today, one developer — and whether adopting one is worth its cost at this scale. Say plainly if the answer is "not yet, and here is the trigger that would change it."

Write the file, then stop. Do not edit any other file.
