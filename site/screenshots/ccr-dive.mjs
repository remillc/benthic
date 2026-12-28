// @ts-check
// The dive of Benthic Desktop's « Full size » carousel picture (task 2026-12-28-688): the real dive « Rockport Wall » of
// the MacDive export tests/data/real-logs/macdive-imperial-gear.xml (anonymised), written as a Subsurface log with its
// rebreather facts kept. Subsurface's MacDive.xslt reads that export as an open-circuit dive and drops the setpoint
// its Shearwater logged in each sample (MacDive's <ppo2>, 0.7 then 1.3 bar). Here the dive computer is a closed-circuit
// rebreather (dctype='CCR'), each sample carries its setpoint, and the trimix 17/32 is the diluent: the profile then
// shows the « Recycleur » band and the « Consigne » layer, as the mock-up docs/mockups/site-bureau-carrousel.dc.html.
// Depths are in feet in the export (its « Canadian » units), temperatures in Celsius.

const FOOT = 0.3048;

/** @param {string} xml @param {string} tag */
const field = (xml, tag) => xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]?.trim() ?? '';

/** @param {number} s */
const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min`;

/**
 * The Subsurface log of the rebreather dive, from the MacDive export's text.
 * @param {string} macdive
 * @returns {string}
 */
export function rebreatherDive(macdive) {
  const dive = macdive.match(/<dive>([\s\S]*?)<\/dive>/)?.[1];
  if (!dive) throw new Error('no dive in the MacDive export');
  const [date, time] = field(dive, 'date').split(' ');
  const site = dive.match(/<site>([\s\S]*?)<\/site>/)?.[1] ?? '';
  const samples = [...dive.matchAll(/<sample>([\s\S]*?)<\/sample>/g)].map((m) => ({
    time: Number(field(m[1], 'time')),
    depth: Number(field(m[1], 'depth')) * FOOT,
    temperature: field(m[1], 'temperature'),
    setpoint: Number(field(m[1], 'ppo2')),
  }));
  const maxDepth = Math.max(...samples.map((s) => s.depth));
  const lines = samples.map((s) => {
    const temp = s.temperature ? ` temp='${Number(s.temperature).toFixed(1)} C'` : '';
    return `  <sample time='${minutes(s.time)}' depth='${s.depth.toFixed(2)} m'${temp} setpoint='${s.setpoint.toFixed(2)} bar' />`;
  });
  return `<divelog program='subsurface' version='3'>
<divesites>
<site uuid='5a1e0688' name='${field(site, 'name')}' gps='${Number(field(site, 'lat')).toFixed(6)} ${Number(field(site, 'lon')).toFixed(6)}' />
</divesites>
<dives>
<dive number='${field(dive, 'diveNumber')}' rating='${field(dive, 'rating')}' divesiteid='5a1e0688' date='${date}' time='${time}' duration='${minutes(Number(field(dive, 'duration')))}'>
  <cylinder size='3.0 l' workpressure='200.0 bar' description='3 ℓ' o2='17.0%' he='32.0%' use='diluent' />
  <cylinder size='3.0 l' workpressure='200.0 bar' description='3 ℓ' o2='100.0%' use='oxygen' />
  <divecomputer model='${field(dive, 'computer')}' dctype='CCR' no_o2sensors='0'>
  <depth max='${maxDepth.toFixed(2)} m' />
${lines.join('\n')}
  </divecomputer>
</dive>
</dives>
</divelog>
`;
}
