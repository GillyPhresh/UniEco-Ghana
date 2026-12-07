// Programme archive photographs, not photographs of this year's applicants.
const photos = [
  {notice:'https://cscuk.fcdo.gov.uk/scholarships/commonwealth-shared-scholarships-applications/',
    path:'/assets/flyers/commonwealth-connect-2022.jpg',credit:'Commonwealth Scholarship Commission · Connect and Collaborate, 2022',
    source:'https://cscuk.fcdo.gov.uk/the-csc-connect-and-collaborate-event-for-commonwealth-scholars/'},
  {notice:'https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters',
    path:'/assets/flyers/erasmus-mundus-anniversary-2024.jpg',credit:'© European Union, 2024 · Erasmus Mundus anniversary',
    source:'https://erasmus-plus.ec.europa.eu/news/beyond-borders-and-boundaries-20-years-of-erasmus-mundus'},
];
export const programmePhoto = (notice?:string) => photos.find(photo=>photo.notice===notice);
