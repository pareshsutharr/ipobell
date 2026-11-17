-- Switch the automatic KFintech allotment check off again (17 Nov 2026).
--
-- Tried on the live project the same day: KFintech's status site does not serve its issue list to requests that
-- identify themselves as this app ("KFintech issue list is not available"), so no lookup could be made. No PAN
-- was sent. With the switch off, KFintech IPOs use the registrar's own page inside the app, as before, and the
-- scheduled run sends its one reminder instead of retrying a lookup that cannot work.

update public.registrar_state
   set auto_enabled = false,
       note = 'Off. Tried 17 Nov 2026: the status site did not serve its issue list to this app, so no lookup was possible.',
       fail_count = 0,
       cooldown_until = null,
       updated_at = now()
 where driver = 'kfintech';
