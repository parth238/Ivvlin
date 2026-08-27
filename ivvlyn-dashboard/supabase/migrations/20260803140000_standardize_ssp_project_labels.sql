-- Store and display the same approved SSP project label in Supabase and Zoho.
-- Scope is the SSP tenant and leads created on or after 1 August 2026 IST.

do $$
declare
  ssp_client_id constant uuid := '370d4053-be24-4368-8f8b-68d8d9da4b03';
  august_start constant timestamptz := '2026-07-31T18:30:00.000Z';
begin
  update public.projects
  set display_name = case name
    when 'singapore-miracle' then 'Miracle'
    when 'singapore-marina' then 'Marina'
    when 'singapore-one-street' then 'One Street'
    when 'the-grand-virasat' then 'Virasat A'
    when 'the-grand-riyasat' then 'Riyasat Mahal'
    when 'king-estate-maharaja' then 'Maharaja'
    when 'oracle-city' then 'Oracle City'
    when 'luxuria' then 'Luxuria B'
    when 'brokers-form' then 'Brokers Form'
    else display_name
  end
  where client_id = ssp_client_id
    and name in (
      'singapore-miracle', 'singapore-marina', 'singapore-one-street',
      'the-grand-virasat', 'the-grand-riyasat', 'king-estate-maharaja',
      'oracle-city', 'luxuria', 'brokers-form'
    );

  update public.leads
  set
    primary_project_name = case
      when lower(coalesce(primary_project_name, '')) ~ 'miracle|navlakha' then 'Miracle'
      when lower(coalesce(primary_project_name, '')) ~ 'marina' then 'Marina'
      when lower(coalesce(primary_project_name, '')) ~ 'one street|onestreet|lig' then 'One Street'
      when lower(coalesce(primary_project_name, '')) ~ 'virasat' then 'Virasat A'
      when lower(coalesce(primary_project_name, '')) ~ 'riyasat' then 'Riyasat Mahal'
      when lower(coalesce(primary_project_name, '')) ~ 'maharaja|king estate' then 'Maharaja'
      when lower(coalesce(primary_project_name, '')) ~ 'oracle' then 'Oracle City'
      when lower(coalesce(primary_project_name, '')) ~ 'luxuria|british grand' then 'Luxuria B'
      when lower(coalesce(primary_project_name, '')) ~ 'broker' then 'Brokers Form'
      else primary_project_name
    end,
    property_interest = case
      when lower(coalesce(property_interest, '')) ~ 'miracle|navlakha' then 'Miracle'
      when lower(coalesce(property_interest, '')) ~ 'marina' then 'Marina'
      when lower(coalesce(property_interest, '')) ~ 'one street|onestreet|lig' then 'One Street'
      when lower(coalesce(property_interest, '')) ~ 'virasat' then 'Virasat A'
      when lower(coalesce(property_interest, '')) ~ 'riyasat' then 'Riyasat Mahal'
      when lower(coalesce(property_interest, '')) ~ 'maharaja|king estate' then 'Maharaja'
      when lower(coalesce(property_interest, '')) ~ 'oracle' then 'Oracle City'
      when lower(coalesce(property_interest, '')) ~ 'luxuria|british grand' then 'Luxuria B'
      when lower(coalesce(property_interest, '')) ~ 'broker' then 'Brokers Form'
      else property_interest
    end,
    ad_project = case
      when lower(coalesce(ad_project, '')) ~ 'miracle|navlakha' then 'Miracle'
      when lower(coalesce(ad_project, '')) ~ 'marina' then 'Marina'
      when lower(coalesce(ad_project, '')) ~ 'one street|onestreet|lig' then 'One Street'
      when lower(coalesce(ad_project, '')) ~ 'virasat' then 'Virasat A'
      when lower(coalesce(ad_project, '')) ~ 'riyasat' then 'Riyasat Mahal'
      when lower(coalesce(ad_project, '')) ~ 'maharaja|king estate' then 'Maharaja'
      when lower(coalesce(ad_project, '')) ~ 'oracle' then 'Oracle City'
      when lower(coalesce(ad_project, '')) ~ 'luxuria|british grand' then 'Luxuria B'
      when lower(coalesce(ad_project, '')) ~ 'broker' then 'Brokers Form'
      else ad_project
    end
  where client_id = ssp_client_id
    and created_at >= august_start;
end $$;
