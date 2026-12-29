// Expected primary colour per fixture, read from each site's screenshot and its known brand colours.
// `held` = held out: the rules were never tuned on these sites, so their score is the honest one.
// `alt` = other answers a designer would also accept (e.g. a brand colour vs a monochrome site's CTA).
export const TRUTH = {
  'airbnb.com': { primary: '#FF385C' },
  'allbirds.com': { primary: '#212121', mono: true },
  'basecamp.com': { primary: '#117AF3' },
  'duolingo.com': { primary: '#58CC02' },
  'figma.com': { primary: '#000000', mono: true },
  'glossier.com': { primary: '#000000', mono: true },
  'gymshark.com': { primary: '#0D1012', mono: true },
  'linear.app': { primary: '#5E6AD2', alt: ['#E5E5E6'] },
  'mailchimp.com': { primary: '#FFE01B' },
  'notion.com': { primary: '#0075DE' },
  'oatly.com': { primary: '#000000', mono: true },
  'tailwindcss.com': { primary: '#00BCFF', alt: ['#38BDF8'] },
  'vercel.com': { primary: '#171717', mono: true },
  'asana.com': { primary: '#FF584A', held: true },
  'canva.com': { primary: '#8B3DFF', alt: ['#7D2AE8', '#00C4CC'], held: true },
  'dropbox.com': { primary: '#0061FE', held: true },
  'hubspot.com': { primary: '#FF4800', held: true },
  'lego.com': { primary: '#E3000B', held: true },
  'slack.com': { primary: '#730394', alt: ['#4A154B'], held: true },
  'spotify.com': { primary: '#1ED760', held: true },
  'zapier.com': { primary: '#FF4F00', held: true },
};
