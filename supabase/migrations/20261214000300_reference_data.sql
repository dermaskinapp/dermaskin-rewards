-- Dermaskin Rewards: reference data needed in every environment.
-- Sites are rows, so Cardiff and Bristol are added later without code changes.
--
-- NOTE: Chester currently uses the Manchester contact details. Update the row
-- if Chester gets its own numbers.

insert into public.sites
  (slug, name, whatsapp_number, phone_number, email, emergency_number,
   instagram_handle, instagram_url, facebook_url, sort_order)
values
  ('manchester', 'Manchester', '0161 850 5060', '0161 850 5060', 'Manchester@dermaskin.co.uk',
   '07465 419942', '@dermaskin.mcr', 'https://www.instagram.com/dermaskin.mcr/',
   'https://www.facebook.com/share/1KYx6cvZxt/', 1),
  ('chester', 'Chester', '0161 850 5060', '0161 850 5060', 'Manchester@dermaskin.co.uk',
   '07465 419942', '@dermaskin.mcr', 'https://www.instagram.com/dermaskin.mcr/',
   'https://www.facebook.com/share/1KYx6cvZxt/', 2);

-- Offer templates (editable later by the manager).
-- Wording must stay treatment-neutral: never name or imply Botox or any
-- prescription-only medicine (CAP Code rule 12.12).
insert into public.offer_templates (key, name, patient_message, value_pence, activate_days, use_days)
values
  ('birthday', 'Birthday treat',
   'Happy birthday from everyone at Dermaskin! Here''s £25 off your next visit.',
   2500, 14, 28),
  ('seasonal', 'Seasonal offer',
   'A seasonal thank-you from Dermaskin: £20 off your next visit.',
   2000, 14, 28),
  ('winback', 'We miss you',
   'It''s been a while. We''d love to see you again, so here''s £25 off your next visit.',
   2500, 14, 28);
