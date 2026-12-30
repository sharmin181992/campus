-- Initial Bangladesh private-university directory.
-- Source: UGC Bangladesh official private university directory:
-- https://www.ugc.gov.bd/universities/private-universities
-- Email domains are intentionally empty until each institution's student email
-- domain is verified from an authoritative university source. Students use
-- private student-ID review until a domain is confirmed.
insert into public.universities (name, short_name, slug, sector, active, allowed_email_domains)
values
('North South University','NSU','north-south-university','private',true,'{}'),
('University of Science & Technology Chittagong','USTC','university-of-science-technology-chittagong','private',true,'{}'),
('Independent University, Bangladesh','IUB','independent-university-bangladesh','private',true,'{}'),
('Central Women''s University','CWU','central-womens-university','private',true,'{}'),
('International University of Business Agriculture and Technology','IUBAT','iubat','private',true,'{}'),
('International Islamic University Chittagong','IIUC','international-islamic-university-chittagong','private',true,'{}'),
('Ahsanullah University of Science and Technology','AUST','aust','private',true,'{}'),
('American International University-Bangladesh','AIUB','aiub','private',true,'{}'),
('East West University','EWU','east-west-university','private',true,'{}'),
('University of Asia Pacific','UAP','university-of-asia-pacific','private',true,'{}'),
('Gono Bishwabidyalay','GB','gono-bishwabidyalay','private',true,'{}'),
('The People''s University of Bangladesh','PUB','peoples-university-bangladesh','private',true,'{}'),
('Asian University of Bangladesh','AUB','asian-university-bangladesh','private',true,'{}'),
('Dhaka International University','DIU','dhaka-international-university','private',true,'{}'),
('Manarat International University','MIU','manarat-international-university','private',true,'{}'),
('BRAC University','BRACU','brac-university','private',true,'{}'),
('Bangladesh University','BU','bangladesh-university','private',true,'{}'),
('Leading University','LU','leading-university','private',true,'{}'),
('BGC Trust University Bangladesh','BGCTUB','bgc-trust-university-bangladesh','private',true,'{}'),
('Sylhet International University','SIU','sylhet-international-university','private',true,'{}'),
('University of Development Alternative','UODA','university-development-alternative','private',true,'{}'),
('Premier University','PU','premier-university','private',true,'{}'),
('Southeast University','SEU','southeast-university','private',true,'{}')
on conflict (slug) do nothing;
