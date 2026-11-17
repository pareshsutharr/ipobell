-- Switch the automatic KFintech allotment check on (17 Nov 2026, at the owner's request, to try it on the live project).
--
-- The driver identifies itself as this app and does not imitate a browser. If KFintech's service declines such
-- requests, lookups come back as "could not check" and the app offers the registrar's own page, as before.
-- To switch it off again:  update public.registrar_state set auto_enabled = false where driver = 'kfintech';

update public.registrar_state
   set auto_enabled = true,
       note = 'Switched on 17 Nov 2026 to try the automatic lookup. Switch off if the registrar declines it.',
       fail_count = 0,
       cooldown_until = null,
       updated_at = now()
 where driver = 'kfintech';
