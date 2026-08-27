-- Add Aakash Greens to the Sarthak Singapore Group project catalogue.
do $$
declare
  ssp_client_id constant uuid := '370d4053-be24-4368-8f8b-68d8d9da4b03';
begin
  if not exists (
    select 1 from public.projects
    where client_id = ssp_client_id
      and name = 'aakash-greens'
  ) then
    insert into public.projects (
      client_id,
      name,
      display_name,
      location_text,
      description,
      configurations,
      brochure_url,
      map_link,
      salesperson_name,
      salesperson_phone,
      is_active
    ) values (
      ssp_client_id,
      'aakash-greens',
      'Aakash Greens',
      'Aakash Green, Main Road, Village Bada Bangrada, Opp. Gomatgiri, Indore-Depalpur Road, Indore, Madhya Pradesh',
      '850 plots. RERA Approved; RERA ID reported as P-IND-23-4378. Features include 15+ theme-based gardens, kids play area, dedicated jogging tracks, community space, concrete roads, partial underground electricity, 24/7 security, bank loan availability, gated/planned township, peaceful and pollution-free environment, and a prime location near the airport and metro.',
      '800, 1000, 1200, and 1500 sq. ft. plots',
      'https://drive.google.com/file/d/1pLCvbT_Of-sWarsIpScvgiHoVoM3t9OY/view?usp=drive_link',
      'https://maps.app.goo.gl/8zy6LcJrYsExeBLQ8',
      'Parakh Kosthi',
      '8878692988',
      true
    );
  end if;
end $$;
