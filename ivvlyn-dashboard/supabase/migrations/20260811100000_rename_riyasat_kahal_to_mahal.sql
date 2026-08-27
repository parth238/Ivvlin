-- Correct the historic typo while retaining it as an input alias in application code.
do $$
declare
  ssp_client_id constant uuid := '370d4053-be24-4368-8f8b-68d8d9da4b03';
begin
  update public.projects
  set display_name = 'Riyasat Mahal'
  where client_id = ssp_client_id
    and name = 'the-grand-riyasat'
    and display_name = 'Riyasat Kahal';

  update public.leads
  set
    primary_project_name = case when primary_project_name = 'Riyasat Kahal' then 'Riyasat Mahal' else primary_project_name end,
    property_interest = case when property_interest = 'Riyasat Kahal' then 'Riyasat Mahal' else property_interest end,
    ad_project = case when ad_project = 'Riyasat Kahal' then 'Riyasat Mahal' else ad_project end
  where client_id = ssp_client_id
    and (
      primary_project_name = 'Riyasat Kahal'
      or property_interest = 'Riyasat Kahal'
      or ad_project = 'Riyasat Kahal'
    );
end $$;
