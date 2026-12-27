// SPDX-License-Identifier: GPL-2.0
// The demo logbook of the App Store screenshots (task 2026-12-27-686): Valérie's 64 dives on 11 sites, 2019 to 2026, the
// last one today (the pictures' clock is set to Monday 2026-12-21, 18 h 22). Dive N° 64, Les Escoumins, is a decompression
// dive: about 15 min at 26–30 m, a slow ascent along the wall, air then EAN50 from 21 m (gas switch at 24 min 20 s), stops at
// 6 m and 3 m, the computer's stops written in the samples (3 m, then 6 m, then 3 m) for the profile's Déco layer.
// The other dives, the Bonaire trip (10–17 October 2026, N° 54–62) and the numbers of the mock-ups' screens
// (docs/mockups/app-store/ecran-*) come from those screens. Same data in every language, metric units; only the diver's own
// words that a diver of that language would have written (suits, tags, notes) follow the language.
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The diver's own words, per language (never translated by the app: written here as that diver would). */
export const WORDS = {
  fr: { dry: 'Étanche', wet: 'Humide 5 mm', photo: 'photographie', shore: 'plongée du bord', river: 'fleuve', trip64: 'Eau très claire sous 10 m, thermocline marquée vers 18 m. Phoque gris au retour.', bonaire: 'Tarpons de nuit au Salt Pier le 14. Redemander Rudy comme guide.' },
  en: { dry: 'Drysuit', wet: 'Wetsuit 5 mm', photo: 'photography', shore: 'shore dive', river: 'river', trip64: 'Very clear water below 10 m, sharp thermocline near 18 m. Grey seal on the way back.', bonaire: 'Night tarpons at Salt Pier on the 14th. Ask for Rudy as guide again.' },
  de: { dry: 'Trockenanzug', wet: 'Nassanzug 5 mm', photo: 'Fotografie', shore: 'Landtauchgang', river: 'Fluss', trip64: 'Sehr klares Wasser unter 10 m, deutliche Sprungschicht bei 18 m. Kegelrobbe beim Rückweg.', bonaire: 'Tarpune nachts am Salt Pier am 14. Wieder Rudy als Guide anfragen.' },
  es: { dry: 'Traje seco', wet: 'Neopreno 5 mm', photo: 'fotografía', shore: 'inmersión desde costa', river: 'río', trip64: 'Agua muy clara por debajo de 10 m, termoclina marcada hacia 18 m. Foca gris al volver.', bonaire: 'Tarpones de noche en Salt Pier el 14. Volver a pedir a Rudy como guía.' },
  it: { dry: 'Muta stagna', wet: 'Muta umida 5 mm', photo: 'fotografia', shore: 'immersione da riva', river: 'fiume', trip64: 'Acqua molto limpida sotto i 10 m, termoclino netto verso i 18 m. Foca grigia al ritorno.', bonaire: 'Tarponi di notte al Salt Pier il 14. Richiedere Rudy come guida.' },
  ja: { dry: 'ドライスーツ', wet: 'ウェットスーツ 5 mm', photo: '写真', shore: 'ビーチダイブ', river: '川', trip64: '10 m 以深はとても透明、18 m 付近にはっきりした水温躍層。帰りにハイイロアザラシ。', bonaire: '14日の夜に Salt Pier でターポン。次もガイドは Rudy に。' },
  ko: { dry: '드라이슈트', wet: '웨트슈트 5 mm', photo: '사진', shore: '비치 다이빙', river: '강', trip64: '10 m 아래 시야가 아주 좋음, 18 m 근처 뚜렷한 수온약층. 돌아오는 길에 회색물범.', bonaire: '14일 밤 Salt Pier에서 타폰. 가이드는 다시 Rudy로 요청.' },
  zh: { dry: '干式潜水服', wet: '湿式潜水服 5 mm', photo: '摄影', shore: '岸潜', river: '河流', trip64: '10 米以下水很清，18 米附近温跃层明显。返回时看到灰海豹。', bonaire: '14 日晚上在 Salt Pier 看到大海鲢。下次还请 Rudy 当导潜。' },
};

const SITES = {
  escoumins: { uuid: 'b0a10001', name: 'Les Escoumins', gps: '48.3214 -69.4103', temp: [3, 9], city: 'Côte-Nord', region: 'Québec' },
  cap: { uuid: 'b0a10002', name: 'Cap-de-Bon-Désir', gps: '48.2715 -69.4689', temp: [3, 8], city: 'Côte-Nord', region: 'Québec' },
  memphre: { uuid: 'b0a10003', name: 'Lac Memphrémagog', gps: '45.0890 -72.2700', temp: [8, 18], city: 'Estrie', region: 'Québec' },
  ladygrey: { uuid: 'b0a10004', name: 'Épave du Lady Grey', gps: '46.8040 -71.1640', temp: [6, 12], city: 'Capitale-Nationale', region: 'Québec' },
  saguenay: { uuid: 'b0a10005', name: 'Parc marin du Saguenay', gps: '48.1480 -69.7130', temp: [2, 6], city: 'Côte-Nord', region: 'Québec' },
  saltpier: { uuid: 'b0a10006', name: 'Salt Pier', gps: '12.0844 -68.2755', temp: [28, 29], region: 'Bonaire', country: 'Pays-Bas caribéens' },
  steps: { uuid: 'b0a10007', name: '1000 Steps', gps: '12.2207 -68.3378', temp: [28, 29], region: 'Bonaire', country: 'Pays-Bas caribéens' },
  hilma: { uuid: 'b0a10008', name: 'Hilma Hooker', gps: '12.1023 -68.2885', temp: [28, 29], region: 'Bonaire', country: 'Pays-Bas caribéens' },
  karpata: { uuid: 'b0a10009', name: 'Karpata', gps: '12.2196 -68.3517', temp: [28, 29], region: 'Bonaire', country: 'Pays-Bas caribéens' },
  twinrocks: { uuid: 'b0a1000a', name: 'Twin Rocks', gps: '13.6896 120.8851', temp: [26, 27], city: 'Anilao', region: 'Batangas', country: 'Philippines' },
  cathedral: { uuid: 'b0a1000b', name: 'Cathedral Rock', gps: '13.6873 120.8777', temp: [26, 27], city: 'Anilao', region: 'Batangas', country: 'Philippines' },
};

/**
 * The dives: [number, site, date, time, max depth (m), minutes, options]. Options: wet (5 mm wetsuit, else the drysuit),
 * michael / julie (buddies), photo (the tag), rating, trip.
 */
const DIVES = [
  [1, 'memphre', '2019-07-14', '10:20', 12.8, 46, { wet: 1 }],
  [2, 'memphre', '2019-08-04', '09:50', 11.6, 44, { wet: 1, michael: 1 }],
  [3, 'escoumins', '2019-09-08', '11:10', 12.1, 44, { michael: 1 }],
  [4, 'escoumins', '2020-07-19', '10:30', 16.4, 47, { michael: 1 }],
  [5, 'cap', '2020-08-16', '13:00', 14.9, 45, {}],
  [6, 'escoumins', '2021-06-27', '10:00', 15.8, 49, { michael: 1 }],
  [7, 'memphre', '2021-07-11', '09:40', 14.2, 52, { wet: 1 }],
  [8, 'escoumins', '2021-07-25', '10:15', 18.9, 46, { michael: 1 }],
  [9, 'cap', '2021-08-22', '11:30', 17.5, 47, { michael: 1 }],
  [10, 'ladygrey', '2021-09-12', '10:05', 16.7, 48, {}],
  [11, 'twinrocks', '2022-03-12', '09:00', 18.2, 55, { wet: 1, photo: 1, trip: 'anilao' }],
  [12, 'cathedral', '2022-03-13', '09:20', 22.5, 49, { wet: 1, photo: 1, trip: 'anilao' }],
  [13, 'twinrocks', '2022-03-14', '08:45', 16.9, 58, { wet: 1, photo: 1, trip: 'anilao' }],
  [14, 'cathedral', '2022-03-15', '09:10', 20.4, 51, { wet: 1, photo: 1, trip: 'anilao' }],
  [15, 'twinrocks', '2022-03-16', '09:00', 15.3, 57, { wet: 1, photo: 1, trip: 'anilao' }],
  [16, 'escoumins', '2022-07-03', '10:40', 19.8, 46, { michael: 1 }],
  [17, 'cap', '2022-07-24', '11:00', 21.0, 42, { michael: 1 }],
  [18, 'escoumins', '2022-08-14', '10:10', 20.6, 43, { michael: 1, trip: 'cote2022' }],
  [19, 'cap', '2022-08-15', '13:30', 18.4, 40, { michael: 1, trip: 'cote2022' }],
  [20, 'escoumins', '2023-06-18', '10:30', 21.7, 47, { michael: 1 }],
  [21, 'saguenay', '2023-07-09', '11:00', 19.2, 44, { michael: 1, trip: 'saguenay2023' }],
  [22, 'saguenay', '2023-07-10', '10:20', 24.0, 41, { michael: 1, trip: 'saguenay2023' }],
  [23, 'escoumins', '2023-07-30', '10:00', 22.8, 48, {}],
  [24, 'cap', '2023-08-20', '10:45', 20.1, 50, { michael: 1, photo: 1 }],
  [25, 'memphre', '2023-08-27', '09:30', 13.5, 54, { wet: 1 }],
  [26, 'escoumins', '2023-09-17', '10:15', 23.4, 50, { michael: 1 }],
  [27, 'escoumins', '2024-05-26', '10:30', 18.6, 42, { michael: 1 }],
  [28, 'cap', '2024-06-09', '11:00', 22.4, 45, { michael: 1 }],
  [29, 'escoumins', '2024-06-23', '10:00', 25.1, 47, {}],
  [30, 'escoumins', '2024-07-06', '09:40', 29.8, 40, { michael: 1, trip: 'cote2024' }],
  [31, 'cap', '2024-07-07', '10:10', 28.4, 43, { michael: 1, trip: 'cote2024' }],
  [32, 'escoumins', '2024-07-08', '09:50', 24.7, 46, { michael: 1, trip: 'cote2024' }],
  [33, 'escoumins', '2024-07-28', '10:25', 23.9, 49, { michael: 1, photo: 1 }],
  [34, 'memphre', '2024-08-11', '09:30', 21.6, 51, {}],
  [35, 'escoumins', '2024-08-25', '10:40', 26.8, 44, { michael: 1 }],
  [36, 'cap', '2024-09-08', '11:15', 24.2, 46, {}],
  [37, 'escoumins', '2024-09-22', '10:05', 22.5, 48, { michael: 1 }],
  [38, 'escoumins', '2024-10-06', '10:30', 21.3, 45, { michael: 1, photo: 1 }],
  [39, 'saguenay', '2024-10-20', '11:00', 18.7, 39, { michael: 1 }],
  [40, 'escoumins', '2025-05-25', '10:10', 20.4, 46, { michael: 1 }],
  [41, 'cap', '2025-06-01', '10:40', 24.9, 47, { michael: 1 }],
  [42, 'escoumins', '2025-06-15', '09:55', 26.1, 49, { michael: 1 }],
  [43, 'escoumins', '2025-06-29', '10:20', 23.6, 51, {}],
  [44, 'cap', '2025-07-06', '11:05', 25.5, 48, { michael: 1, photo: 1 }],
  [45, 'escoumins', '2025-08-10', '10:00', 24.8, 50, { michael: 1 }],
  [46, 'escoumins', '2025-08-24', '10:35', 22.0, 52, { michael: 1 }],
  [47, 'escoumins', '2025-09-14', '10:15', 19.9, 53, {}],
  [48, 'escoumins', '2025-06-08', '10:25', 15.2, 51, { michael: 1 }],
  [49, 'cap', '2025-06-21', '11:00', 21.3, 46, { michael: 1 }],
  [50, 'saguenay', '2025-07-12', '14:30', 19.6, 39, { michael: 1 }],
  [51, 'escoumins', '2025-07-26', '10:05', 27.3, 44, { michael: 1 }],
  [52, 'ladygrey', '2026-08-31', '13:20', 24.5, 38, { michael: 1 }],
  [53, 'memphre', '2026-09-14', '09:50', 16.8, 52, { michael: 1 }],
  [54, 'saltpier', '2026-10-10', '09:10', 12.0, 63, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [55, 'steps', '2026-10-10', '14:00', 18.0, 55, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [56, 'hilma', '2026-10-11', '09:30', 31.0, 41, { wet: 1, michael: 1, julie: 1, photo: 1, rating: 5, trip: 'bonaire' }],
  [57, 'karpata', '2026-10-12', '09:05', 22.0, 52, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire', nitrox: 1 }],
  [58, 'saltpier', '2026-10-13', '09:20', 14.0, 58, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [59, 'steps', '2026-10-14', '09:15', 20.0, 54, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [60, 'hilma', '2026-10-15', '09:00', 29.0, 43, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [61, 'karpata', '2026-10-16', '09:30', 19.0, 56, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [62, 'karpata', '2026-10-17', '09:00', 16.0, 46, { wet: 1, michael: 1, julie: 1, photo: 1, trip: 'bonaire' }],
  [63, 'cap', '2026-12-13', '11:15', 22.1, 41, { michael: 1 }],
  [64, 'escoumins', '2026-12-21', '10:40', 30.2, 47, { michael: 1, rating: 4 }],
];
// N° 48–51 are dated before N° 40–47 in the list above only by their numbers: they are the mock-ups' rows (the logbook shows
// N° 51 to 48 under 2025). The others of 2025 move before them.
const FIX_2025 = { 40: '2025-05-11', 41: '2025-05-18', 42: '2025-05-24', 43: '2025-05-25', 44: '2025-05-31', 45: '2025-06-01', 46: '2025-06-06', 47: '2025-06-07' };

const TRIPS = {
  anilao: { location: 'Anilao', notes: '' },
  cote2022: { location: 'Côte-Nord', notes: '' },
  saguenay2023: { location: 'Saguenay', notes: '' },
  cote2024: { location: 'Côte-Nord', notes: '' },
  bonaire: { location: 'Bonaire', notes: 'bonaire' },
};

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')} min`;

/** A pseudo-random series, the same at every run. */
function random(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** The turns of an ordinary dive: descent, the bottom in steps, a slow ascent, a safety stop at 5 m, the surface. */
function ordinaryPlan(max, minutes, rnd) {
  const end = minutes * 60;
  const pts = [[0, 0], [90 + rnd() * 60, max * 0.85], [200 + rnd() * 100, max]];
  const bottomEnd = end * (0.45 + rnd() * 0.1);
  pts.push([bottomEnd * 0.6, max * (0.82 + rnd() * 0.1)], [bottomEnd, max * (0.72 + rnd() * 0.1)]);
  pts.push([end * 0.72, max * 0.45], [end * 0.84, 5], [end - 60, 4.6], [end, 0]);
  return pts;
}

/** N° 64: the decompression dive. */
const PLAN_64 = [[0, 0], [90, 17], [180, 29.4], [300, 30.2], [420, 27.5], [600, 25.5], [780, 24.4], [900, 23.7], [1020, 24.3],
  [1140, 24.4], [1260, 24.4], [1320, 24.2], [1400, 22.6], [1460, 21.0], [1530, 20.8], [1600, 18.6], [1700, 14.5], [1800, 10.5], [1920, 7.5],
  [2010, 6.0], [2280, 6.0], [2340, 3.0], [2760, 3.0], [2820, 0]];

function depthAt(plan, t) {
  const i = plan.findIndex(([pt]) => pt >= t);
  if (i <= 0) return plan[Math.max(0, i)][1];
  const [t0, d0] = plan[i - 1], [t1, d1] = plan[i];
  return d0 + ((d1 - d0) * (t - t0)) / (t1 - t0);
}

function diveXml([number, siteKey, date0, time, max, minutes, o], words) {
  const site = SITES[siteKey];
  const date = FIX_2025[number] ?? date0;
  const rnd = random(number * 7919);
  const end = minutes * 60;
  const is64 = number === 64;
  const plan = is64 ? PLAN_64 : ordinaryPlan(max, minutes, rnd);
  const [tCold, tWarm] = site.temp;
  const month = Number(date.slice(5, 7));
  const surfaceT = tCold + (tWarm - tCold) * (month >= 7 && month <= 9 ? 1 : month === 6 || month === 10 ? 0.6 : 0.2);
  const bottomT = is64 ? 2.8 : Math.max(tCold - 0.5, surfaceT - (tWarm - tCold) * 0.6 - max * 0.08);
  let samples = '';
  let sum = 0, n = 0, minT = 99, deepest = 0;
  for (let t = 0; t <= end; t += 10) {
    let d = t === 0 || t >= end ? 0 : depthAt(plan, t);
    if (d > 6 && !(is64 && t > 1440)) d += (rnd() - 0.5) * 0.6;
    if (t > 0 && t < end && Math.abs(d - max) < 0.4 && !is64) d = Math.min(d, max);
    d = Math.max(0, Math.min(d, max));
    if (is64 && t === 300) d = max;
    if (!is64 && t === Math.round(plan[2][0] / 10) * 10) d = max;
    sum += d; n++; deepest = Math.max(deepest, d);
    let attrs = `time='${mmss(t)}' depth='${d.toFixed(2)} m'`;
    if (t % 30 === 0 || is64) {
      const temp = is64 ? 2.85 + 0.65 * Math.exp(-d / 8) + (t > 1440 ? 0.1 : 0) : surfaceT - (surfaceT - bottomT) * Math.min(1, d / Math.max(1, max));
      minT = Math.min(minT, temp);
      attrs += ` temp='${temp.toFixed(1)} C'`;
    }
    if (is64) {
      const back = t <= 1460 ? 225 - (130 * t) / 1460 : 95;
      const stage = t <= 1460 ? 200 : 200 - (50 * (t - 1460)) / (end - 1460);
      attrs += ` pressure='${back.toFixed(1)} bar'`;
      if (t >= 1460) attrs += ` pressure1='${stage.toFixed(1)} bar'`;
      // The computer's stops: none, then 3 m from 16 min, 6 m from 21 min, 3 m again from 38 min, until 46 min.
      const stop = t >= 960 && t < 1260 ? 3 : t >= 1260 && t < 2280 ? 6 : t >= 2280 && t < 2760 ? 3 : 0;
      if (stop) {
        const left = stop === 6 ? Math.max(60, 2280 - t) : Math.max(60, 2760 - t);
        const tts = Math.round((stop === 6 ? (d - 6) / 9 * 60 + Math.max(0, 2280 - Math.max(t, 2010)) + 420 : left + 30) / 60) * 60;
        attrs += ` stoptime='${mmss(Math.round(Math.min(left, 900) / 60) * 60)}' stopdepth='${stop.toFixed(1)} m' in_deco='1' tts='${mmss(Math.max(60, t === 1320 ? 540 : tts))}'`;
      } else attrs += ` ndl='${mmss(t < 960 ? Math.max(0, (960 - t) / 2) : 0)}' in_deco='0'`;
    }
    samples += `  <sample ${attrs} />\n`;
  }
  const mean = sum / n;
  const buddies = [o.michael && 'Michael', o.julie && 'Julie Gagnon'].filter(Boolean).join(', ');
  const tags = [o.photo && words.photo, is64 && words.shore, is64 && words.river].filter(Boolean).join(', ');
  const tropical = tWarm > 20;
  // The cylinders: a 12 L steel cylinder in the St. Lawrence, an aluminium 80 in the tropics (EAN33 on N° 57: the planner's
  // starting dive), plus N° 64's EAN50 stage.
  let cylinders;
  if (is64) cylinders = "  <cylinder size='12.0 l' workpressure='232.0 bar' description='12ℓ 232 bar' start='225.0 bar' end='95.0 bar' />\n  <cylinder size='5.7 l' workpressure='207.0 bar' description='AL40' o2='50.0%' start='200.0 bar' end='150.0 bar' depth='21.0 m' />\n";
  else if (o.nitrox) cylinders = "  <cylinder size='12.0 l' workpressure='232.0 bar' description='12ℓ 232 bar' o2='33.0%' start='195.0 bar' end='89.0 bar' />\n";
  else {
    const used = Math.round((14 + rnd() * 3) * ((mean / 10 + 1) * minutes) / (tropical ? 11.1 : 12));
    cylinders = tropical
      ? `  <cylinder size='11.1 l' workpressure='207.0 bar' description='AL80' start='200.0 bar' end='${Math.max(50, 200 - used)}.0 bar' />\n`
      : `  <cylinder size='12.0 l' workpressure='232.0 bar' description='12ℓ 232 bar' start='220.0 bar' end='${Math.max(50, 220 - used)}.0 bar' />\n`;
  }
  const rating = o.rating ?? 3 + (number % 3 === 0 ? 1 : 0);
  const salt = siteKey === 'memphre' ? 1000 : siteKey === 'ladygrey' ? 1000 : 1030;
  const air = is64 ? -6 : tropical ? 30 : month === 12 ? -4 : Math.round(surfaceT + 8);
  return `<dive number='${number}' rating='${rating}'${is64 ? " otu='30' cns='13%'" : ''}${tags ? ` tags='${tags}'` : ''} divesiteid='${site.uuid}' date='${date}' time='${time}:00' duration='${minutes}:00 min'>
${buddies ? `  <buddy>${buddies}</buddy>\n` : ''}  <suit>${o.wet ? words.wet : words.dry}</suit>
${is64 ? `  <notes>${words.trip64}</notes>\n` : ''}${cylinders}  <divecomputer model='Shearwater Perdix 2' deviceid='3a2f1c07'>
  <depth max='${deepest.toFixed(2)} m' mean='${(is64 ? 16.3 : mean).toFixed(2)} m' />
  <temperature air='${air.toFixed(1)} C' water='${(is64 ? 2.8 : minT).toFixed(1)} C' />
  <surface pressure='1.013 bar' />
  <water salinity='${salt} g/l' />
  <extradata key='Serial' value='3A2F1C07' />
  <extradata key='Deco model' value='${is64 ? 'ZHL-16C GF 50/75' : 'GF 50/75'}' />
${is64 ? "  <event time='24:20 min' type='25' flags='2' value='50' name='gaschange' cylinder='1' />\n" : ''}${samples}  </divecomputer>
</dive>
`;
}

/** Writes the logbook for `lang` in the temporary folder and returns its path. */
export function appstoreLogbook(lang = 'fr') {
  const words = WORDS[lang] ?? WORDS.en;
  // The place under a site's name (« Côte-Nord, Québec »): its taxonomy, city (category 5), first level (3) and country (2).
  const geo = (cat, value) => (value ? `  <geo cat='${cat}' origin='2' value='${value}' />\n` : '');
  const sites = Object.values(SITES).map((s) => `<site uuid='${s.uuid}' name='${s.name}' gps='${s.gps}'>\n${geo(2, s.country)}${geo(3, s.region)}${geo(5, s.city)}</site>`).join('\n');
  const sorted = DIVES.slice().sort((a, b) => (FIX_2025[a[0]] ?? a[2]).localeCompare(FIX_2025[b[0]] ?? b[2]) || a[3].localeCompare(b[3]));
  let body = '';
  let open = null;
  for (const d of sorted) {
    const trip = d[6].trip ?? null;
    if (open && open !== trip) { body += '</trip>\n'; open = null; }
    if (trip && open !== trip) {
      const t = TRIPS[trip];
      body += `<trip date='${d[2]}' time='${d[3]}:00' location='${t.location}'>\n${t.notes ? `<notes>${words[t.notes]}</notes>\n` : ''}`;
      open = trip;
    }
    body += diveXml(d, words);
  }
  if (open) body += '</trip>\n';
  const xml = `<divelog program='subsurface' version='3'>\n<settings>\n  <autogroup state='1' />\n</settings>\n<divesites>\n${sites}\n</divesites>\n<dives>\n${body}</dives>\n</divelog>\n`;
  const file = path.join(tmpdir(), `benthic-appstore-logbook-${lang}.ssrf`);
  writeFileSync(file, xml);
  return file;
}
