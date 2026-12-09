begin;

insert into public.outreach_partners(url,organisation,notice,channel,email_subject,email_body) values
('https://www.bravegh.org/contact','BRAVE Ghana','Partnership enquiry — explore sharing verified youth and tertiary-community resources','braveghanaproject@gmail.com',
'Could we explore a student-community partnership with BRAVE Ghana?',
$body$Hello BRAVE Ghana team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. We are building a digital community where people in Ghana’s tertiary institutions can discover useful services, opportunities and local businesses.

I saw that BRAVE Ghana welcomes partnership enquiries. Would you be open to a brief conversation about sharing relevant youth or tertiary-community resources through UniEco? If there is a suitable contact person or a preferred process, please point me in the right direction.

Thank you for your work and for considering the enquiry.

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$),
('https://feedghana.org/contact/','Foundation for Education Equity and Development (FEED Ghana)','Partnership enquiry — education and youth-community collaboration','partnerships@feedghana.org',
'Exploring an education-community collaboration with FEED Ghana',
$body$Hello FEED Ghana team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. UniEco connects Ghana’s tertiary communities with useful services, opportunities and organisations.

Your website welcomes partnership enquiries. I would appreciate the opportunity to learn whether FEED Ghana has a suitable education, youth or community initiative that could be shared with tertiary students, or whether there is another way our platforms could support awareness of your work.

If this is relevant, could you advise on the best next step and the appropriate contact person?

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$),
('https://ydpghana.org/become-a-partner/','Youth Development Project Ghana','Partnership invitation — youth development and tertiary communities','info@ydpghana.org',
'Could UniEco Ghana help share a YDP Ghana youth opportunity?',
$body$Hello Youth Development Project Ghana team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. Our platform helps people across Ghana’s tertiary institutions discover useful services, events and opportunities.

I saw your invitation for partners and would welcome a brief discussion about whether any current or upcoming youth-development opportunities are appropriate to share with tertiary students. We would link interested people to your official information and application process.

If this could be useful, please let me know the right person to speak with and any guidance for prospective partners.

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$),
('https://hodtechnologies.com/contact','HOD Inc','Business partnership enquiry — technology and tertiary-community collaboration','info@hodtechnologies.com',
'A technology-community partnership enquiry from UniEco Ghana',
$body$Hello HOD Inc team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. We are developing a digital platform for Ghana’s tertiary communities to discover services, opportunities and businesses.

Your contact page lists a channel for partnership enquiries. Could we arrange a short conversation to explore whether there is a relevant way to introduce your work or opportunities to our community? If another colleague handles this, I would be grateful if you could direct me to them.

Thank you for your time.

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$),
('https://bydessyocean.com','Dessy Ocean','Creator collaboration enquiry — public creator partnership contact','partnerships@dessy-ocean.com',
'A Ghanaian student-community collaboration enquiry',
$body$Hello Dessy Ocean team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. We are building a platform that helps tertiary students and communities across Ghana discover businesses, services and opportunities.

I’m reaching out through the public partnerships contact on your website to ask whether you are open to discussing a creator collaboration that could introduce UniEco to students in a useful, authentic way. If so, please let me know your preferred process, audience-fit requirements and the right next step. There is no assumption of a commitment; I would be glad to share a short overview first.

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$),
('https://www.julianaamoateng.com/faq/','Juliana Amoateng','Creator collaboration enquiry — public business contact for collaborations','biz@julianaamoateng.com',
'Could we discuss a UniEco Ghana creator collaboration?',
$body$Hello Juliana Amoateng team,

I’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. Our platform brings together Ghana’s tertiary communities to discover useful services, opportunities and businesses.

Your FAQ lists this address for collaboration enquiries. Would you be open to considering a content collaboration that introduces UniEco to students and young people in a clear and practical way? If this is of interest, please share your preferred process and any information you would need from us to assess fit.

Thank you for considering it.

Kind regards,
Gilbert Asare Marfo
Managing Director, UniEco Ghana
info@uniecoghana.com$body$)
on conflict(url) do nothing;

commit;
