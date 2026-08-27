-- Give Aakash Greens its own client tenant and move the project out of Sarthak.
do $$
declare
  aakash_client_id uuid;
begin
  select id into aakash_client_id
  from public.clients
  where business_name = 'Aakash Greens'
  order by created_at
  limit 1;

  if aakash_client_id is null then
    insert into public.clients (
      business_name, agent_name, industry, city, state, status,
      email_enabled, whatsapp_enabled, instagram_enabled, facebook_enabled,
      sms_enabled, owner_email, salesperson_name, salesperson_phone
    ) values (
      'Aakash Greens', 'Vaani', 'real_estate', 'Indore', 'Madhya Pradesh', 'active',
      false, false, false, false,
      false, null, 'Parakh Kosthi', '8878692988'
    )
    returning id into aakash_client_id;
  end if;

  update public.projects
  set
    client_id = aakash_client_id,
    display_name = 'Aakash Greens',
    location_text = 'Aakash Green, Main Road, Village Bada Bangrada, Opp. Gomatgiri, Indore-Depalpur Road, Indore, Madhya Pradesh',
    description = '850 plots. RERA Approved; RERA ID reported as P-IND-23-4378. Features include 15+ theme-based gardens, kids play area, dedicated jogging tracks, community space, concrete roads, partial underground electricity, 24/7 security, bank loan availability, gated/planned township, peaceful and pollution-free environment, and a prime location near the airport and metro.',
    configurations = '800, 1000, 1200, and 1500 sq. ft. plots',
    rera_number = 'P-IND-23-4378',
    brochure_url = 'https://drive.google.com/file/d/1pLCvbT_Of-sWarsIpScvgiHoVoM3t9OY/view?usp=drive_link',
    map_link = 'https://maps.app.goo.gl/8zy6LcJrYsExeBLQ8',
    salesperson_name = 'Parakh Kosthi',
    salesperson_phone = '8878692988',
    is_active = true
  where name = 'aakash-greens';
end $$;
