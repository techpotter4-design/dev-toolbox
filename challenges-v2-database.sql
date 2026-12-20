-- DevToolbox Challenges V2. Legacy challenge tables/RPCs are intentionally untouched.
-- One daily run: five advanced questions, three strikes, one 20-coin reward after all five.
create schema if not exists private;
create table if not exists private.challenge_bank_v2 (
 id uuid primary key default gen_random_uuid(), category text not null,
 difficulty text not null check (difficulty in ('advanced','expert')),
 title text not null, prompt text not null, code_snippet text not null default '',
 options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
 answer text not null, explanation text not null, reference_url text not null,
 reference_label text not null, active boolean not null default true,
 created_at timestamptz not null default now(), unique(category,title)
);
create table if not exists private.challenge_daily_runs_v2 (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 challenge_date date not null, question_ids uuid[] not null,
 question_index integer not null default 1 check(question_index between 1 and 5),
 question_token uuid not null default gen_random_uuid(),
 strikes_remaining integer not null default 3 check(strikes_remaining between 0 and 3),
 correct_count integer not null default 0 check(correct_count between 0 and 5),
 completed boolean not null default false, failed boolean not null default false,
 reward_claimed boolean not null default false, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(user_id,challenge_date),
 check(not(completed and failed)), check(not reward_claimed or completed), check(cardinality(question_ids)=5)
);
alter table private.challenge_bank_v2 enable row level security;
alter table private.challenge_daily_runs_v2 enable row level security;
create index if not exists challenge_bank_v2_active_idx on private.challenge_bank_v2(active,difficulty,category);
create index if not exists challenge_daily_runs_v2_user_date_idx on private.challenge_daily_runs_v2(user_id,challenge_date desc);
revoke all on private.challenge_bank_v2 from public,anon,authenticated;
revoke all on private.challenge_daily_runs_v2 from public,anon,authenticated;
insert into private.challenge_bank_v2(category,difficulty,title,prompt,code_snippet,options,answer,explanation,reference_url,reference_label)
values
('JavaScript Runtime','expert','Microtask starvation','A browser handler queues a Promise callback. That callback recursively queues another microtask. A timer is already due. What is the most accurate consequence?','queueMicrotask(() => {
  queueMicrotask(function again() { queueMicrotask(again); });
});
setTimeout(() => console.log("timer"), 0);','["The timer always runs before the first microtask", "The microtask queue can keep draining and delay the timer and rendering", "The browser automatically moves recursive microtasks to a worker", "The timer cancels the microtask chain"]'::jsonb,'The microtask queue can keep draining and delay the timer and rendering','The event loop drains microtasks until the queue is empty. A microtask that continually enqueues another can prevent later tasks and rendering from running.','https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide','MDN · Microtask guide'),
('JavaScript Runtime','expert','Abort after headers','A fetch resolves with a Response. Before `await response.json()` finishes consuming the body, the controller is aborted. What should robust code expect?','const response = await fetch(url, { signal: controller.signal });
controller.abort();
const data = await response.json();','["The parsed object is guaranteed because headers arrived", "Body consumption may reject with AbortError", "AbortController can only cancel before response headers", "The browser retries automatically"]'::jsonb,'Body consumption may reject with AbortError','AbortController can abort fetch, response-body consumption, or streams. Receiving headers does not guarantee that reading the body completes.','https://developer.mozilla.org/en-US/docs/Web/API/AbortController','MDN · AbortController'),
('JavaScript Runtime','advanced','Promise ordering','What is the output order in a browser environment?','console.log("A");
setTimeout(() => console.log("B"), 0);
Promise.resolve().then(() => console.log("C"));
queueMicrotask(() => console.log("D"));
console.log("E");','["A E B C D", "A E C D B", "A C D E B", "A E D C B"]'::jsonb,'A E C D B','Synchronous code runs first. Promise reactions and queueMicrotask callbacks are microtasks, drained before the timer task, in enqueue order.','https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide','MDN · Microtask guide'),
('JavaScript Runtime','expert','Stale search race','Search request R1 for `ca` starts before R2 for `cat`. R2 returns first, then R1 returns late. Which design prevents stale R1 from overwriting R2?','// Both requests update the same results state when they resolve.','["Debounce only", "Abort the prior request and guard commits with a monotonically increasing request id", "Use setTimeout(0) before state updates", "Sort responses by payload size"]'::jsonb,'Abort the prior request and guard commits with a monotonically increasing request id','Cancellation reduces wasted work, but a response may already have completed. A request-generation check prevents an older result from committing.','https://developer.mozilla.org/en-US/docs/Web/API/AbortController','MDN · AbortController'),
('Node.js Streams','expert','Backpressure contract','A Node writable stream write() returns false. What should a producer do to respect backpressure?','if (!destination.write(chunk)) {
  // producer must decide whether to continue
}','["Stop producing until `drain` fires", "Destroy the destination immediately", "Write empty buffers until true", "Ignore it; false means the chunk was rejected"]'::jsonb,'Stop producing until `drain` fires','The chunk was accepted into the internal buffer, but the producer should pause until drain. Continuing unbounded writes can grow memory use.','https://nodejs.org/api/stream.html','Node.js · Streams'),
('PostgreSQL','expert','Concurrent wallet spend','Two requests read a 100-coin balance and each try to spend 80 coins. Which database-side design prevents both spends succeeding?','SELECT balance_available FROM private.coin_wallets WHERE user_id = $1;
-- application checks then updates later','["Trust the browser to disable the second button", "Lock the wallet row with SELECT FOR UPDATE inside the transaction, then validate and update", "Use a localStorage mutex", "Run read and update as separate HTTP requests"]'::jsonb,'Lock the wallet row with SELECT FOR UPDATE inside the transaction, then validate and update','A row-level FOR UPDATE lock serializes competing writers on that wallet row until transaction end. The second transaction sees the committed balance before deciding.','https://www.postgresql.org/docs/current/explicit-locking.html','PostgreSQL · Explicit locking'),
('PostgreSQL','expert','Serializable retry','A transaction running at SERIALIZABLE fails with SQLSTATE 40001. What should the application do?','BEGIN ISOLATION LEVEL SERIALIZABLE; -- concurrent conflicting work','["Treat it as permanent corruption", "Retry the entire transaction from the beginning with bounded retry/backoff", "Retry only the last UPDATE outside the transaction", "Disable constraints and continue"]'::jsonb,'Retry the entire transaction from the beginning with bounded retry/backoff','PostgreSQL aborts a serializable transaction when it detects a serialization anomaly. Retry the whole transaction because earlier reads may no longer be valid.','https://www.postgresql.org/docs/current/transaction-iso.html','PostgreSQL · Transaction isolation'),
('Supabase / PostgreSQL','expert','RLS update invisibility','An authenticated user has an UPDATE policy for their row but no SELECT policy. An UPDATE request affects zero rows. What is the likely cause?','UPDATE profiles SET display_name = ''New'' WHERE id = auth.uid();','["PostgreSQL requires a SELECT policy to expose rows for UPDATE under RLS", "Supabase blocks every browser UPDATE", "UUID comparisons are case-sensitive", "The update requires a SECURITY DEFINER trigger"]'::jsonb,'PostgreSQL requires a SELECT policy to expose rows for UPDATE under RLS','An UPDATE needs matching row visibility as well as an UPDATE policy. Without SELECT visibility, no target row may be visible to update.','https://supabase.com/docs/guides/database/postgres/row-level-security','Supabase · Row Level Security'),
('Application Security','expert','SSRF DNS rebinding','A service validates that a user-supplied hostname resolves to a public IP, then its HTTP client performs a fresh DNS lookup at connection time. What gap remains?','// validate DNS result, then fetch(userSuppliedUrl)','["No gap; DNS answers cannot change", "DNS rebinding / TOCTOU; enforce the validated destination at connection time and re-check redirects", "Only a CORS issue", "TLS certificates block private IPs"]'::jsonb,'DNS rebinding / TOCTOU; enforce the validated destination at connection time and re-check redirects','An attacker can change DNS between validation and connection. Validate A and AAAA records, block forbidden ranges, pin the validated destination, and apply policy to redirects/retries.','https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html','OWASP · SSRF Prevention'),
('TLS / Cryptography','expert','TLS 1.3 Finished','In TLS 1.3, what security property does the Finished message primarily provide?','verify_data = HMAC(finished_key, Transcript-Hash(handshake_context));','["It compresses application data", "Handshake authentication and confirmation that both sides derived expected keys/transcript", "It negotiates DNS records", "It replaces certificate validation in every mode"]'::jsonb,'Handshake authentication and confirmation that both sides derived expected keys/transcript','The Finished MAC authenticates the handshake transcript and confirms possession of derived handshake key material. Incorrect verify_data causes handshake failure.','https://www.rfc-editor.org/rfc/rfc8446.html','RFC 8446 · TLS 1.3'),
('Kubernetes','advanced','Readiness vs liveness','A pod is healthy but temporarily cannot reach a required dependency during warm-up. You want it removed from Service traffic without restarting it. Which probe should fail?','','["Startup probe", "Liveness probe", "Readiness probe", "A postStart hook"]'::jsonb,'Readiness probe','Readiness determines whether a pod should receive traffic. Liveness is for detecting a process that should restart; startup gates the other probes during initialization.','https://kubernetes.io/docs/concepts/workloads/pods/probes/','Kubernetes · Container probes'),
('Distributed Systems','expert','Lease expiry is not enough','A worker obtains a 10-second distributed lock, pauses for 20 seconds, then resumes and writes after another worker acquired the lock. What protects the resource from the stale worker?','','["Increase lock TTL to one hour", "Use monotonically increasing fencing tokens and reject older tokens at the resource", "Delete the lock key twice", "Use client wall-clock time"]'::jsonb,'Use monotonically increasing fencing tokens and reject older tokens at the resource','Lease expiry cannot stop a paused process from resuming. Fencing tokens let the protected resource reject writes from an older lock holder.','https://redis.io/docs/latest/manual/patterns/distributed-locks/','Redis · Distributed locks'),
('API Design','expert','Idempotency under retries','A payment API times out after committing a charge. The client retries and risks a duplicate charge. What is the strongest server-side design?','','["Ignore retries by IP for 24 hours", "Persist a client idempotency key with the operation result under a unique constraint; return stored result on replay", "Generate a new random key on every retry", "Rely on client timeout inspection"]'::jsonb,'Persist a client idempotency key with the operation result under a unique constraint; return stored result on replay','The server atomically associates a stable idempotency key with the business operation and result. A unique constraint handles concurrent duplicate submissions.','https://www.rfc-editor.org/rfc/rfc9110.html','RFC 9110 · HTTP Semantics'),
('Networking','expert','Longest-prefix match','A router has 10.20.0.0/16 via A and 10.20.8.0/21 via B. Where is 10.20.11.9 forwarded?','','["Via A because /16 was installed first", "Via B because /21 is the more specific matching prefix", "Load-balanced equally", "Dropped because two routes match"]'::jsonb,'Via B because /21 is the more specific matching prefix','Routing uses longest-prefix match. 10.20.11.9 is within 10.20.8.0/21, which is more specific than /16.','https://www.rfc-editor.org/rfc/rfc1812.html','RFC 1812 · IPv4 Router Requirements'),
('Networking','expert','TCP retransmission ambiguity','A TCP sender retransmits a segment because its ACK was delayed, then receives an ACK that could acknowledge either transmission. What does Karn’s algorithm recommend?','','["Use the RTT sample unchanged", "Do not sample RTT from retransmitted segments unless timestamps disambiguate", "Set retransmission timeout to zero", "Disable exponential backoff"]'::jsonb,'Do not sample RTT from retransmitted segments unless timestamps disambiguate','The ACK is ambiguous, so using it for RTT estimation can corrupt the estimator. Karn’s algorithm avoids samples from retransmitted data unless timestamps resolve ambiguity.','https://www.rfc-editor.org/rfc/rfc6298.html','RFC 6298 · TCP RTO'),
('Security Engineering','expert','JWT algorithm confusion','A backend trusts the JWT header alg and dynamically chooses a verification algorithm without enforcing the issuer’s configured algorithm. What is the core flaw?','','["JWT payloads are always encrypted", "The verifier trusts attacker-controlled algorithm metadata instead of an explicit algorithm allowlist and key-type binding", "The token has too many claims", "The signature is public"]'::jsonb,'The verifier trusts attacker-controlled algorithm metadata instead of an explicit algorithm allowlist and key-type binding','Verification must accept only expected algorithms and the correct key type. Token headers are untrusted input, not security policy.','https://www.rfc-editor.org/rfc/rfc8725.html','RFC 8725 · JWT Best Current Practices'),
('PostgreSQL','expert','Upsert race','Two concurrent requests both check a username is unused, then both insert it. What is the authoritative protection?','','["A frontend availability check", "A UNIQUE constraint/index on the normalized username with conflict handling", "READ COMMITTED without a constraint", "A delay between check and insert"]'::jsonb,'A UNIQUE constraint/index on the normalized username with conflict handling','Application pre-checks race. A unique constraint is enforced atomically by PostgreSQL and arbitrates concurrent inserts.','https://www.postgresql.org/docs/current/ddl-constraints.html','PostgreSQL · Constraints'),
('Web Security','expert','CSRF defense','A cookie-authenticated state-changing endpoint accepts cross-site form submissions. SameSite=None is required for an integration. Which defense should be added?','','["Rely on CORS response headers alone", "Use a CSRF token or equivalent origin-bound request validation and validate Origin/Referer where appropriate", "Move session id to localStorage", "Allow every OPTIONS request"]'::jsonb,'Use a CSRF token or equivalent origin-bound request validation and validate Origin/Referer where appropriate','CORS does not stop every cross-site form submission. Cookie-authenticated state changes need CSRF defenses appropriate to the integration.','https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html','OWASP · CSRF Prevention'),
('Concurrency','expert','Optimistic concurrency','Two clients read document version 12. Client A saves version 13. Client B then saves its stale edit. Which pattern prevents B silently overwriting A?','UPDATE documents SET body=$1, version=13 WHERE id=$2 AND version=12;','["Last write wins with no condition", "UPDATE ... WHERE id = ? AND version = 12, then require exactly one row updated", "Client timestamp comparison only", "Increase connection pool size"]'::jsonb,'UPDATE ... WHERE id = ? AND version = 12, then require exactly one row updated','Compare-and-swap via a version predicate makes the update conditional on the version read. Zero rows updated signals a conflict.','https://www.postgresql.org/docs/current/sql-update.html','PostgreSQL · UPDATE'),
('Cloud Architecture','advanced','Readiness during rollout','A new pod passes liveness but returns HTTP 500 because required configuration has not loaded. Which mechanism should keep it out of traffic until ready?','','["Liveness only", "Readiness probe, with startup gating if initialization is slow", "More replicas", "A PodDisruptionBudget alone"]'::jsonb,'Readiness probe, with startup gating if initialization is slow','Readiness controls Service endpoint eligibility. Startup probes can delay readiness/liveness checks until slow initialization completes.','https://kubernetes.io/docs/concepts/workloads/pods/probes/','Kubernetes · Container probes')
on conflict(category,title) do update set difficulty=excluded.difficulty,prompt=excluded.prompt,code_snippet=excluded.code_snippet,options=excluded.options,answer=excluded.answer,explanation=excluded.explanation,reference_url=excluded.reference_url,reference_label=excluded.reference_label,active=true;

create or replace function public.challenge_get_daily_v2()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_date date:=(now() at time zone 'UTC')::date;
 v_run private.challenge_daily_runs_v2%rowtype; v_q private.challenge_bank_v2%rowtype; v_balance bigint;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 insert into private.challenge_daily_runs_v2(user_id,challenge_date,question_ids)
 select v_user,v_date,array(select b.id from private.challenge_bank_v2 b where b.active order by md5(b.id::text||v_user::text||v_date::text) limit 5)
 where (select count(*) from private.challenge_bank_v2 where active)>=5
 on conflict(user_id,challenge_date) do nothing;
 select * into v_run from private.challenge_daily_runs_v2 where user_id=v_user and challenge_date=v_date for update;
 if not found then raise exception 'Challenge bank needs at least five active questions'; end if;
 if not v_run.completed and not v_run.failed then
  select * into v_q from private.challenge_bank_v2 where id=v_run.question_ids[v_run.question_index];
 end if;
 select balance_available into v_balance from private.coin_wallets where user_id=v_user;
 return jsonb_build_object('date',v_date,'strikes_remaining',v_run.strikes_remaining,'correct_count',v_run.correct_count,
  'question_index',v_run.question_index,'total_questions',5,'completed',v_run.completed,'failed',v_run.failed,
  'reward_claimed',v_run.reward_claimed,'reward_amount',20,'balance',coalesce(v_balance,0),
  'question_token',case when not v_run.completed and not v_run.failed then v_run.question_token else null end,
  'question',case when v_q.id is null then null else jsonb_build_object('id',v_q.id,'category',v_q.category,
   'difficulty',v_q.difficulty,'title',v_q.title,'prompt',v_q.prompt,'code_snippet',v_q.code_snippet,
   'options',v_q.options,'reference_url',v_q.reference_url,'reference_label',v_q.reference_label) end);
end; $$;

create or replace function public.challenge_submit_answer_v2(p_question_id uuid,p_question_token uuid,p_answer text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_date date:=(now() at time zone 'UTC')::date;
 v_run private.challenge_daily_runs_v2%rowtype; v_q private.challenge_bank_v2%rowtype;
 v_correct boolean; v_balance bigint; v_reward integer:=20;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_run from private.challenge_daily_runs_v2 where user_id=v_user and challenge_date=v_date for update;
 if not found then raise exception 'No active daily run. Reload the challenge.'; end if;
 if v_run.completed or v_run.failed then return jsonb_build_object('success',false,'finished',true,'message','Today’s run is already finished.'); end if;
 if p_question_id is distinct from v_run.question_ids[v_run.question_index] or p_question_token is distinct from v_run.question_token then
  return jsonb_build_object('success',false,'stale',true,'message','This answer belongs to an older question attempt.');
 end if;
 select * into v_q from private.challenge_bank_v2 where id=p_question_id and active;
 if not found then raise exception 'Challenge question is unavailable'; end if;
 v_correct:=lower(trim(coalesce(p_answer,'')))=lower(trim(v_q.answer));
 if v_correct then
  if v_run.question_index=5 then
   update private.challenge_daily_runs_v2 set correct_count=5,completed=true,question_token=gen_random_uuid(),updated_at=now() where id=v_run.id returning * into v_run;
   if not v_run.reward_claimed then
    insert into private.coin_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
    select balance_available into v_balance from private.coin_wallets where user_id=v_user for update;
    update private.coin_wallets set balance_available=balance_available+v_reward,total_received=total_received+v_reward,updated_at=now()
     where user_id=v_user returning balance_available into v_balance;
    update private.challenge_daily_runs_v2 set reward_claimed=true,updated_at=now() where id=v_run.id returning * into v_run;
    insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
     values(v_user,'challenge_reward',v_reward,v_balance,'Completed advanced daily developer challenge','daily_challenge_v2',v_run.id);
   end if;
  else
   update private.challenge_daily_runs_v2 set correct_count=correct_count+1,question_index=question_index+1,question_token=gen_random_uuid(),updated_at=now()
    where id=v_run.id returning * into v_run;
  end if;
 else
  update private.challenge_daily_runs_v2 set strikes_remaining=greatest(0,strikes_remaining-1),failed=(strikes_remaining-1)<=0,
   question_token=gen_random_uuid(),updated_at=now() where id=v_run.id returning * into v_run;
 end if;
 select balance_available into v_balance from private.coin_wallets where user_id=v_user;
 return jsonb_build_object('success',true,'correct',v_correct,'answer',v_q.answer,'explanation',v_q.explanation,
  'strikes_remaining',v_run.strikes_remaining,'correct_count',v_run.correct_count,'question_index',v_run.question_index,
  'completed',v_run.completed,'failed',v_run.failed,'reward_claimed',v_run.reward_claimed,
  'reward',case when v_run.completed and v_run.reward_claimed then v_reward else 0 end,'balance',coalesce(v_balance,0));
end; $$;
revoke all on function public.challenge_get_daily_v2() from public,anon;
revoke all on function public.challenge_submit_answer_v2(uuid,uuid,text) from public,anon;
grant execute on function public.challenge_get_daily_v2() to authenticated;
grant execute on function public.challenge_submit_answer_v2(uuid,uuid,text) to authenticated;
notify pgrst,'reload schema';
