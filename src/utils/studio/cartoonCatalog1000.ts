import {
  AnatomyRig,
  EyeBlinkState,
  FacialExtraPreset,
  HAIR_COLOR_PRESETS,
  HairStylePreset,
  HatStylePreset,
  HeadBodyRatioMode,
  MouthExpression,
  SKIN_TONE_PRESETS,
  createDefaultAnatomyRig,
  solveJointDragWithConstraints,
} from '../cartoonAnatomyEngine';
import type { CartoonBubble, BubbleKind } from './cartoonOverlays';
import { instantiateCartoonProp } from './cartoonPropsLibrary';
import type { StudioTextObject, StudioVectorObject } from './studioTypes';

export type CartoonSectorId =
  | 'all'
  | 'siasa'
  | 'uchumi'
  | 'elimu'
  | 'afya'
  | 'kilimo'
  | 'teknolojia'
  | 'michezo'
  | 'jamii'
  | 'usafiri'
  | 'sheria';

export interface CartoonSectorMeta {
  id: Exclude<CartoonSectorId, 'all'>;
  labelSw: string;
  labelEn: string;
  roles: { sw: string; en: string; badge: string; hat: HatStylePreset; shirtPalette: string[] }[];
  actions: { sw: string; en: string; pose: CartoonPosePreset; bubbleKind: BubbleKind; quoteSw: string }[];
  props: string[];
}

export type CartoonPosePreset =
  | 'pointing_up'
  | 'megaphone_shout'
  | 'cheering_both'
  | 'begging_lean'
  | 'thinking_chin'
  | 'running_stride'
  | 'boss_sitting'
  | 'lecturing'
  | 'crossed_arms'
  | 'holding_prop'
  | 'surprised_jump'
  | 'salute_proud';

export interface CartoonCatalogEntry {
  id: string;
  index: number;
  sector: Exclude<CartoonSectorId, 'all'>;
  sectorLabelSw: string;
  sectorLabelEn: string;
  titleSw: string;
  titleEn: string;
  badgeText: string;
  speechText: string;
  bubbleKind: BubbleKind;
  ratioMode: HeadBodyRatioMode;
  pose: CartoonPosePreset;
  hairStyle: HairStylePreset;
  hatStyle: HatStylePreset;
  facialExtra: FacialExtraPreset;
  outfitStyle: 'casual' | 'suit_tie' | 'coat' | 'apron' | 'vest';
  noseStyle: 'round' | 'hook' | 'wide' | 'button';
  browMood: 'normal' | 'angry' | 'surprised' | 'worried';
  mouthExpr: MouthExpression;
  blinkState: EyeBlinkState;
  glasses: boolean;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  propId: string | null;
  headRxScale: number;
  torsoScale: number;
  waistScale: number;
  headTiltDeg: number;
}

const PANTS_PALETTE = ['#0F172A', '#1E293B', '#312E81', '#3F2718', '#064E3B', '#334155', '#4C1D95'];
const HAIR_STYLES: HairStylePreset[] = ['short', 'afro', 'bob', 'bald_sides', 'spiky', 'cap'];
const FACIAL_EXTRAS: FacialExtraPreset[] = ['none', 'grin_teeth', 'mustache', 'beard', 'monocle', 'shades', 'sweat_drop'];
const OUTFIT_STYLES: ('casual' | 'suit_tie' | 'coat' | 'apron' | 'vest')[] = ['suit_tie', 'casual', 'coat', 'vest', 'apron'];
const NOSE_STYLES: ('round' | 'hook' | 'wide' | 'button')[] = ['round', 'hook', 'wide', 'button'];
const BROW_MOODS: ('normal' | 'angry' | 'surprised' | 'worried')[] = ['normal', 'angry', 'surprised', 'worried'];
const RATIO_MODES: HeadBodyRatioMode[] = ['chibi_1_4', 'cartoon_1_6', 'comic_1_75'];
const MOUTH_EXPRS: MouthExpression[] = ['open_talk', 'smile', 'o_shape', 'frown', 'neutral'];
const BLINK_STATES: EyeBlinkState[] = ['open', 'open', 'half', 'open', 'closed'];

export const CARTOON_SECTORS: CartoonSectorMeta[] = [
  {
    id: 'siasa',
    labelSw: 'Siasa & Utawala',
    labelEn: 'Politics & Civics',
    roles: [
      { sw: 'Mtawala Mkuu', en: 'Big Boss', badge: 'MTAWALA', hat: 'crown', shirtPalette: ['#334155', '#1E293B', '#0E2640'] },
      { sw: 'Mkosoaji Shupavu', en: 'Brave Critic', badge: 'MKOSOAJI', hat: 'none', shirtPalette: ['#7F1D1D', '#475569', '#B80000'] },
      { sw: 'Chawa wa Mtaa', en: 'Flatterer', badge: 'CHAWA', hat: 'cap', shirtPalette: ['#0F766E', '#1D4ED8', '#CA8A04'] },
      { sw: 'Mjumbe wa Kata', en: 'Ward Leader', badge: 'MJUMBE', hat: 'kofia', shirtPalette: ['#1E3A8A', '#065F46', '#78350F'] },
      { sw: 'Mwanaharakati', en: 'Activist', badge: 'HAKI', hat: 'none', shirtPalette: ['#B91C1C', '#D97706', '#047857'] },
      { sw: 'Mpiga Kura', en: 'Voter', badge: 'MPIGA KURA', hat: 'kofia', shirtPalette: ['#0284C7', '#6D28D9', '#0D9488'] },
    ],
    actions: [
      { sw: 'Ahadi Nyingi', en: 'Big Promises', pose: 'megaphone_shout', bubbleKind: 'shout', quoteSw: 'TUTAWAJENGEA DARAJA HATA KAMA HAKUNA MTO!' },
      { sw: 'Kiti cha Enzi', en: 'Throne Boss', pose: 'boss_sitting', bubbleKind: 'speech', quoteSw: 'Hapa hakuna wa kunigusa!' },
      { sw: 'Hoja Kali', en: 'Sharp Question', pose: 'pointing_up', bubbleKind: 'speech', quoteSw: 'Mbona bajeti haiendani na hali halisi?' },
      { sw: 'Kusifu Bila Kikomo', en: 'Nonstop Praise', pose: 'begging_lean', bubbleKind: 'thought', quoteSw: 'Hapa sithubutu kusema ukweli...' },
      { sw: 'Kukimbia Maswali', en: 'Dodging Press', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Sina muda, nina kikao cha dharura!' },
      { sw: 'Kutafakari Sera', en: 'Policy Thinker', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Kodi mpya itamlinda mnyonge au tajiri?' },
      { sw: 'Kupinga Pingu', en: 'Fighting Cuffs', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'Uhuru wa mawazo ni haki yetu!' },
      { sw: 'Kuchambua Mkataba', en: 'Contract Audit', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Vifungu vya siri viwekwe hadharani!' },
      { sw: 'Kujigamba', en: 'Bragging', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Kazi iendelee bila kuhojiwa!' },
    ],
    props: ['megaphone', 'handcuffs', 'wooden_chair', 'red_tie', 'satire_banner_label', 'crown'],
  },
  {
    id: 'uchumi',
    labelSw: 'Uchumi & Biashara',
    labelEn: 'Economy & Business',
    roles: [
      { sw: 'Mfanyabiashara', en: 'Trader', badge: 'BIASHARA', hat: 'none', shirtPalette: ['#0E7490', '#0284C7', '#15803D'] },
      { sw: 'Mchuuzi wa Soko', en: 'Market Vendor', badge: 'SOKONI', hat: 'headscarf', shirtPalette: ['#DB2777', '#EA580C', '#D97706'] },
      { sw: 'Bosi wa Benki', en: 'Banker', badge: 'BENKI', hat: 'none', shirtPalette: ['#1E293B', '#0F172A', '#3730A3'] },
      { sw: 'Mkusanya Kodi', en: 'Tax Collector', badge: 'KODI', hat: 'cap', shirtPalette: ['#0E2640', '#991B1B', '#334155'] },
      { sw: 'Mjasiriamali', en: 'Entrepreneur', badge: 'MTAJI', hat: 'none', shirtPalette: ['#047857', '#7C3AED', '#0369A1'] },
      { sw: 'Mteja Mlalama', en: 'Customer', badge: 'BEI JUU', hat: 'kofia', shirtPalette: ['#B45309', '#475569', '#0F766E'] },
    ],
    actions: [
      { sw: 'Bei Imepanda', en: 'Inflation Shock', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Mkate umepanda tena?! Mshahara uko pale pale!' },
      { sw: 'Pesa Zinaruka', en: 'Flying Cash', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'Faida imeingia mara mbili mwezi huu!' },
      { sw: 'Mkopo Mgumu', en: 'Loan Worry', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Riba ya 28% nitalipaje?' },
      { sw: 'Kuuza Kwa Nguvu', en: 'Street Pitch', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Bei ya jioni! Chukua mbili kwa bei moja!' },
      { sw: 'Kuficha Sanduku', en: 'Briefcase Deal', pose: 'holding_prop', bubbleKind: 'speech', quoteSw: 'Hii ni bajeti ya mradi mpya.' },
      { sw: 'Kupanga Bajeti', en: 'Budget Class', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Akiba kwanza, matumizi baadae!' },
      { sw: 'Kufunga Duka', en: 'Closing Shop', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Tozo zimezidi mtaji wote!' },
      { sw: 'Kukimbilia Soko', en: 'Market Rush', pose: 'running_stride', bubbleKind: 'speech', quoteSw: 'Nachelewa mnada wa asubuhi!' },
      { sw: 'Msimamo wa Bei', en: 'Firm Price', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Bei haipungui hata mia moja!' },
    ],
    props: ['flying_money', 'briefcase', 'red_tie', 'megaphone', 'satire_banner_label'],
  },
  {
    id: 'elimu',
    labelSw: 'Elimu & Shule',
    labelEn: 'Education & School',
    roles: [
      { sw: 'Mwalimu Mkuu', en: 'Headteacher', badge: 'MWALIMU', hat: 'none', shirtPalette: ['#0369A1', '#1E3A8A', '#78350F'] },
      { sw: 'Mwanafunzi Hodari', en: 'Star Student', badge: 'MWANAFUNZI', hat: 'grad_cap', shirtPalette: ['#FFFFFF', '#DBEAFE', '#FEF3C7'] },
      { sw: 'Mhitimu Chuo', en: 'Graduate', badge: 'MHITIMU', hat: 'grad_cap', shirtPalette: ['#0F172A', '#312E81', '#1E293B'] },
      { sw: 'Profesa wa Sayansi', en: 'Professor', badge: 'PROFESA', hat: 'none', shirtPalette: ['#475569', '#064E3B', '#581C87'] },
      { sw: 'Mzazi wa Ada', en: 'Parent', badge: 'MZAZI', hat: 'kofia', shirtPalette: ['#9A3412', '#0E7490', '#4338CA'] },
      { sw: 'Mwanafunzi Mcheshi', en: 'Class Clown', badge: 'DARASANI', hat: 'cap', shirtPalette: ['#F59E0B', '#10B981', '#EF4444'] },
    ],
    actions: [
      { sw: 'Kufundisha Hesabu', en: 'Teaching Math', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Leo tunasoma Sayansi na Ubunifu!' },
      { sw: 'Kusherehekea Digrii', en: 'Graduation Joy', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'Hatimaye tumehitimu! Sasa kazi!' },
      { sw: 'Mshtuko wa Mtihani', en: 'Pop Quiz', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Mtihani wa ghafla leo asubuhi?!' },
      { sw: 'Kutafuta Ajira', en: 'Job Hunt', pose: 'running_stride', bubbleKind: 'thought', quoteSw: 'Vyeti viko safi, natafuta fursa!' },
      { sw: 'Kukumbuka Somo', en: 'Deep Study', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Fomula ya Newton ilikuwa je?' },
      { sw: 'Kuomba Ada', en: 'Fee Plea', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Mwalimu naomba muda hadi Ijumaa!' },
      { sw: 'Tangazo la Shule', en: 'Assembly Call', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Wanafunzi wote mstarini sasa hivi!' },
      { sw: 'Mshindi wa Insha', en: 'Essay Winner', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Kusoma vitabu kunajenga fikra!' },
      { sw: 'Msimamo wa Nidhamu', en: 'Strict Rules', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Simu zote zizimwe darasani!' },
    ],
    props: ['briefcase', 'crown', 'megaphone', 'satire_banner_label', 'sunglasses'],
  },
  {
    id: 'afya',
    labelSw: 'Afya & Hospitali',
    labelEn: 'Health & Hospital',
    roles: [
      { sw: 'Daktari Bingwa', en: 'Specialist Doctor', badge: 'DAKTARI', hat: 'doctor_mirror', shirtPalette: ['#FFFFFF', '#E0F2FE', '#F1F5F9'] },
      { sw: 'Muuguzi Shujaa', en: 'Nurse', badge: 'MUUGUZI', hat: 'headscarf', shirtPalette: ['#0EA5E9', '#14B8A6', '#EC4899'] },
      { sw: 'Mgonjwa Mwoga', en: 'Nervous Patient', badge: 'MGONJWA', hat: 'none', shirtPalette: ['#FEF08A', '#93C5FD', '#E2E8F0'] },
      { sw: 'Mtaalamu wa Lishe', en: 'Nutritionist', badge: 'LISHE', hat: 'chef_hat', shirtPalette: ['#16A34A', '#65A30D', '#0D9488'] },
      { sw: 'Mkaguzi wa Afya', en: 'Health Inspector', badge: 'USALAMA', hat: 'hard_hat', shirtPalette: ['#0E2640', '#1D4ED8', '#0F766E'] },
      { sw: 'Mwanariadha wa Afya', en: 'Fitness Coach', badge: 'MAZOEZI', hat: 'cap', shirtPalette: ['#EA580C', '#DC2626', '#2563EB'] },
    ],
    actions: [
      { sw: 'Sindano Kubwa', en: 'Big Injection', pose: 'pointing_up', bubbleKind: 'speech', quoteSw: 'Usiogope, ni sindano ndogo tu!' },
      { sw: 'Kukimbia Sindano', en: 'Running Away', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Nimeshapona Daktari! Kwaheri!' },
      { sw: 'Ushauri wa Maji', en: 'Drink Water', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Kunywa maji mengi na fanya mazoezi!' },
      { sw: 'Mshangao wa Bili', en: 'Hospital Bill', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Bila bima ya afya hali ni ngumu!' },
      { sw: 'Tangazo la Chanjo', en: 'Health Alert', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Usafi wa mazingira unazuia magonjwa!' },
      { sw: 'Kupima Presha', en: 'Checkup Think', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Nikipunguza sukari na chumvi nitakuwa sawa!' },
      { sw: 'Shukrani ya Kupona', en: 'Recovered Joy', pose: 'cheering_both', bubbleKind: 'speech', quoteSw: 'Afya bora ni utajiri namba moja!' },
      { sw: 'Bosi wa Zahanati', en: 'Clinic Desk', pose: 'boss_sitting', bubbleKind: 'speech', quoteSw: 'Dawa zote ziwepo stoo kwa muda!' },
      { sw: 'Heshima ya Wauguzi', en: 'Nurse Salute', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Tunaokoa maisha kila siku!' },
    ],
    props: ['briefcase', 'megaphone', 'satire_banner_label', 'dust_cloud'],
  },
  {
    id: 'kilimo',
    labelSw: 'Kilimo & Mazingira',
    labelEn: 'Farming & Climate',
    roles: [
      { sw: 'Mkulima Hodari', en: 'Farmer', badge: 'MKULIMA', hat: 'cap', shirtPalette: ['#15803D', '#65A30D', '#B45309'] },
      { sw: 'Afisa Ugani', en: 'Agronomist', badge: 'UGANI', hat: 'hard_hat', shirtPalette: ['#0E7490', '#166534', '#CA8A04'] },
      { sw: 'Mlinzi wa Misitu', en: 'Forest Ranger', badge: 'MISITU', hat: 'helmet', shirtPalette: ['#065F46', '#14532D', '#3F6212'] },
      { sw: 'Mvuvi wa Ziwa', en: 'Fisherman', badge: 'UVUVI', hat: 'cap', shirtPalette: ['#0284C7', '#1D4ED8', '#0F766E'] },
      { sw: 'Mfugaji', en: 'Pastoralist', badge: 'MIFUGO', hat: 'kofia', shirtPalette: ['#9A3412', '#DC2626', '#78350F'] },
      { sw: 'Mwanamazingira', en: 'Eco Hero', badge: 'MAZINGIRA', hat: 'none', shirtPalette: ['#16A34A', '#059669', '#22C55E'] },
    ],
    actions: [
      { sw: 'Furaha ya Mvua', en: 'Rain Celebration', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'Mvua imenyesha! Mavuno yatakuwa mengi!' },
      { sw: 'Kupanda Miti', en: 'Plant Trees', pose: 'pointing_up', bubbleKind: 'speech', quoteSw: 'Kata mti mmoja, panda miti kumi!' },
      { sw: 'Bei ya Mbolea', en: 'Fertilizer Cost', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Bei ya pembejeo ipungue kwa mkulima!' },
      { sw: 'Kufukuza Nzige', en: 'Chasing Pests', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Ondokeni shambani kwangu!' },
      { sw: 'Kuuza Mazao', en: 'Harvest Market', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Mahindi safi na matunda kutoka shambani!' },
      { sw: 'Mshangao wa Ukame', en: 'Drought Shock', pose: 'surprised_jump', bubbleKind: 'speech', quoteSw: 'Mito inakauka, tulinde vyanzo vya maji!' },
      { sw: 'Elimu ya Umwagiliaji', en: 'Irrigation Lesson', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Kilimo cha matone kinaokoa maji!' },
      { sw: 'Kuomba Pembejeo', en: 'Asking Support', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Tupate ruzuku mapema kabla ya msimu!' },
      { sw: 'Ulinzi wa Ardhi', en: 'Land Guard', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Ardhi ni uhai, tuitunze!' },
    ],
    props: ['dust_cloud', 'crown', 'satire_banner_label', 'megaphone'],
  },
  {
    id: 'teknolojia',
    labelSw: 'Teknolojia & Simu',
    labelEn: 'Tech & Digital',
    roles: [
      { sw: 'Mtaalamu wa IT', en: 'Developer', badge: 'TECH PRO', hat: 'none', shirtPalette: ['#0F172A', '#1E293B', '#4338CA'] },
      { sw: 'Influencer wa Mtandao', en: 'Influencer', badge: 'VIRAL', hat: 'cap', shirtPalette: ['#EC4899', '#8B5CF6', '#F59E0B'] },
      { sw: 'Mzee na Smartphone', en: 'Elder & Phone', badge: 'BANDO', hat: 'kofia', shirtPalette: ['#78350F', '#475569', '#0369A1'] },
      { sw: 'Mhandisi wa Umeme', en: 'Engineer', badge: 'MHANDISI', hat: 'hard_hat', shirtPalette: ['#EA580C', '#0284C7', '#334155'] },
      { sw: 'Mbunifu wa Katuni', en: 'Digital Artist', badge: 'MSANII', hat: 'none', shirtPalette: ['#7C3AED', '#DB2777', '#0D9488'] },
      { sw: 'Mtapeli wa Mtandao', en: 'Scammer Alert', badge: 'TAHADHARI', hat: 'cap', shirtPalette: ['#991B1B', '#1E293B', '#B45309'] },
    ],
    actions: [
      { sw: 'Bando Limeisha', en: 'Data Finished', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Bando limeisha katikati ya video?!' },
      { sw: 'Mtandao Uko Kasi', en: 'Fast Wi-Fi', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: '5G imeshika! Kazini mambo ni moto!' },
      { sw: 'Kuchora Katika Studio', en: 'Studio Creator', pose: 'holding_prop', bubbleKind: 'speech', quoteSw: 'Nachora katuni yangu mwenyewe hapa!' },
      { sw: 'Onyo la Utapeli', en: 'Scam Warning', pose: 'pointing_up', bubbleKind: 'shout', quoteSw: 'Usitume namba yako ya siri kwa yeyote!' },
      { sw: 'Kuwaza Code', en: 'Debugging', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Mbona code inagoma mstari wa 42?' },
      { sw: 'Kutangaza App', en: 'App Launch', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Teknolojia inarahisisha biashara!' },
      { sw: 'Kukimbilia Chaja', en: 'Low Battery', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Betri 1%! Chaja iko wapi?!' },
      { sw: 'Mafunzo ya Kompyuta', en: 'Tech Class', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Jifunze ujuzi wa kidijitali leo!' },
      { sw: 'Ulinzi wa Data', en: 'Cyber Guard', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Nywila imara ni ngao yako!' },
    ],
    props: ['sunglasses', 'starburst_sfx', 'satire_banner_label', 'megaphone'],
  },
  {
    id: 'michezo',
    labelSw: 'Michezo & Burudani',
    labelEn: 'Sports & Arts',
    roles: [
      { sw: 'Mchezaji Nyota', en: 'Star Striker', badge: 'MSHAMBULIAJI', hat: 'none', shirtPalette: ['#DC2626', '#16A34A', '#FACC15'] },
      { sw: 'Shabiki wa Damu', en: 'Super Fan', badge: 'SHABIKI', hat: 'cap', shirtPalette: ['#2563EB', '#EA580C', '#16A34A'] },
      { sw: 'Mwamuzi (Refa)', en: 'Referee', badge: 'REFA', hat: 'none', shirtPalette: ['#0F172A', '#F59E0B', '#334155'] },
      { sw: 'Mwanamuziki', en: 'Musician', badge: 'MSANII', hat: 'cap', shirtPalette: ['#9333EA', '#EC4899', '#0E2640'] },
      { sw: 'Kocha Mkuu', en: 'Head Coach', badge: 'KOCHA', hat: 'cap', shirtPalette: ['#1E293B', '#0369A1', '#15803D'] },
      { sw: 'Bondia Hodari', en: 'Boxer', badge: 'BONDIA', hat: 'helmet', shirtPalette: ['#B91C1C', '#1D4ED8', '#0F172A'] },
    ],
    actions: [
      { sw: 'Gooooli!', en: 'Goal Celebration', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'GOOOOOLI! Kombe linakuja nyumbani!' },
      { sw: 'Kadi Nyekundu', en: 'Red Card', pose: 'pointing_up', bubbleKind: 'shout', quoteSw: 'Hiyo ni faulo! Kadi nyekundu!' },
      { sw: 'Mbio za Marathoni', en: 'Sprint Finish', pose: 'running_stride', bubbleKind: 'speech', quoteSw: 'Hakuna kuchoka hadi mstari wa mwisho!' },
      { sw: 'Mshangao wa VAR', en: 'VAR Shock', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Refa tazama VAR vizuri!' },
      { sw: 'Kushangilia Jukwaani', en: 'Concert Hype', pose: 'megaphone_shout', bubbleKind: 'shout', quoteSw: 'Mikono juu! Burudani imewaka!' },
      { sw: 'Mbinu za Uwanjani', en: 'Tactics', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Kipindi cha pili tunashambulia!' },
      { sw: 'Kuomba Penalti', en: 'Penalty Plea', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Refa amenikanyaga ndani ya boksi!' },
      { sw: 'Bingwa wa Mtaa', en: 'Champ Pose', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Nidhamu na mazoezi huleta ushindi!' },
      { sw: 'Mpango wa Ushindi', en: 'Calm Captain', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Hatukati tamaa hadi dakika ya 90!' },
    ],
    props: ['crown', 'megaphone', 'starburst_sfx', 'sunglasses', 'satire_banner_label'],
  },
  {
    id: 'jamii',
    labelSw: 'Jamii & Familia',
    labelEn: 'Society & Family',
    roles: [
      { sw: 'Babu Mwenye Busara', en: 'Wise Grandpa', badge: 'BABU', hat: 'kofia', shirtPalette: ['#78350F', '#475569', '#1E3A8A'] },
      { sw: 'Mama wa Nyumbani', en: 'Super Mom', badge: 'MAMA', hat: 'headscarf', shirtPalette: ['#DB2777', '#0D9488', '#D97706'] },
      { sw: 'Mpishi Mkuu', en: 'Master Chef', badge: 'MPISHI', hat: 'chef_hat', shirtPalette: ['#FFFFFF', '#FEF3C7', '#F8FAFC'] },
      { sw: 'Jirani Mdadisi', en: 'Nosy Neighbor', badge: 'JIRANI', hat: 'none', shirtPalette: ['#EA580C', '#7C3AED', '#0284C7'] },
      { sw: 'Kijana Mtundu', en: 'Playful Kid', badge: 'KIJANA', hat: 'cap', shirtPalette: ['#10B981', '#F59E0B', '#3B82F6'] },
      { sw: 'Mwenyekiti wa Mtaa', en: 'Elder Chair', badge: 'MTAA', hat: 'kofia', shirtPalette: ['#0E2640', '#334155', '#065F46'] },
    ],
    actions: [
      { sw: 'Hekima za Wazee', en: 'Elder Wisdom', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Haraka haraka haina baraka mjukuu wangu!' },
      { sw: 'Mshangao wa Umbea', en: 'Gossip Shock', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Eti unasema nini jirani?!' },
      { sw: 'Furaha ya Familia', en: 'Family Joy', pose: 'cheering_both', bubbleKind: 'speech', quoteSw: 'Umoja na upendo ni nguzo ya familia!' },
      { sw: 'Kupika Pilau', en: 'Cooking Pride', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Chakula kitamu kiko tayari mezani!' },
      { sw: 'Kufikiria Maisha', en: 'Life Reflection', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Kesho nayo ni siku mpya!' },
      { sw: 'Kikao cha Mtaa', en: 'Street Notice', pose: 'megaphone_shout', bubbleKind: 'speech', quoteSw: 'Jumamosi ni siku ya usafi wa mtaa!' },
      { sw: 'Mgeni wa Ghafla', en: 'Rushing Home', pose: 'running_stride', bubbleKind: 'speech', quoteSw: 'Ngoja niwahi kupika kabla hawajafika!' },
      { sw: 'Kuomba Msamaha', en: 'Apology', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Nisamehe sana, sitarudia tena!' },
      { sw: 'Bosi wa Sebule', en: 'Living Room Boss', pose: 'boss_sitting', bubbleKind: 'speech', quoteSw: 'Remote ya TV iko mikononi mwangu leo!' },
    ],
    props: ['wooden_chair', 'satire_banner_label', 'crown', 'flying_money'],
  },
  {
    id: 'usafiri',
    labelSw: 'Usafiri & Miji',
    labelEn: 'Transport & City',
    roles: [
      { sw: 'Dereva wa Daladala', en: 'Bus Driver', badge: 'DEREVA', hat: 'cap', shirtPalette: ['#0284C7', '#0E2640', '#334155'] },
      { sw: 'Kondakta Mchangamfu', en: 'Conductor', badge: 'KONDA', hat: 'cap', shirtPalette: ['#EA580C', '#16A34A', '#CA8A04'] },
      { sw: 'Mwendesha Bodaboda', en: 'Boda Rider', badge: 'BODABODA', hat: 'helmet', shirtPalette: ['#DC2626', '#1D4ED8', '#0F766E'] },
      { sw: 'Trafiki wa Barabarani', en: 'Traffic Officer', badge: 'TRAFIKI', hat: 'cap', shirtPalette: ['#FFFFFF', '#F8FAFC', '#E2E8F0'] },
      { sw: 'Abiria Aliyechelewa', en: 'Late Passenger', badge: 'ABIRIA', hat: 'none', shirtPalette: ['#7C3AED', '#0D9488', '#B45309'] },
      { sw: 'Mjenzi wa Barabara', en: 'Road Builder', badge: 'UJENZI', hat: 'hard_hat', shirtPalette: ['#F59E0B', '#EA580C', '#0369A1'] },
    ],
    actions: [
      { sw: 'Foleni ya Asubuhi', en: 'Traffic Jam', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Masaa matatu kwenye foleni moja?!' },
      { sw: 'Kaita Abiria', en: 'Calling Riders', pose: 'megaphone_shout', bubbleKind: 'shout', quoteSw: 'Posta! Kariakoo! Ingia haraka nafasi ipo!' },
      { sw: 'Simamisha Gari', en: 'Stop Check', pose: 'pointing_up', bubbleKind: 'shout', quoteSw: 'Simama pembeni! Leseni na bima yako wapi?' },
      { sw: 'Kimbilia Gari', en: 'Chasing Bus', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Subiri konda! Napanda hapo mbele!' },
      { sw: 'Onyo la Usalama', en: 'Road Safety', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Vaa kofia ngumu, mwendo kasi unaua!' },
      { sw: 'Omba Punguzo', en: 'Fare Bargain', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Kaka nina buku tu, nishushe stendi!' },
      { sw: 'Kutafuta Njia', en: 'Shortcut Plan', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Nikipita njia ya mkato nitawahi!' },
      { sw: 'Heshima Barabarani', en: 'Safe Salute', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Tii sheria za barabarani kwa usalama!' },
      { sw: 'Msimamo wa Nauli', en: 'Fixed Fare', pose: 'crossed_arms', bubbleKind: 'speech', quoteSw: 'Nauli mpya ni mia nane tu!' },
    ],
    props: ['dust_cloud', 'megaphone', 'sunglasses', 'satire_banner_label'],
  },
  {
    id: 'sheria',
    labelSw: 'Sheria & Haki',
    labelEn: 'Law & Justice',
    roles: [
      { sw: 'Hakimu Mkuu', en: 'Chief Judge', badge: 'HAKIMU', hat: 'none', shirtPalette: ['#0F172A', '#7F1D1D', '#1E293B'] },
      { sw: 'Wakili Msomi', en: 'Advocate', badge: 'WAKILI', hat: 'none', shirtPalette: ['#1E293B', '#334155', '#0E2640'] },
      { sw: 'Askari wa Doria', en: 'Police Officer', badge: 'POLISI', hat: 'cap', shirtPalette: ['#3F2718', '#0E2640', '#334155'] },
      { sw: 'Shahidi wa Tukio', en: 'Witness', badge: 'SHAHIDI', hat: 'headscarf', shirtPalette: ['#0284C7', '#16A34A', '#D97706'] },
      { sw: 'Mfungwa Mwombaji', en: 'Suspect', badge: 'MSHTAKIWA', hat: 'none', shirtPalette: ['#F97316', '#64748B', '#CBD5E1'] },
      { sw: 'Mtetezi wa Katiba', en: 'Rights Defender', badge: 'KATIBA', hat: 'none', shirtPalette: ['#047857', '#B80000', '#1D4ED8'] },
    ],
    actions: [
      { sw: 'Amri ya Mahakama', en: 'Court Ruling', pose: 'pointing_up', bubbleKind: 'shout', quoteSw: 'Kesi imefunguliwa! Ukweli utadhihirika!' },
      { sw: 'Pingamizi Mahakamani', en: 'Objection!', pose: 'cheering_both', bubbleKind: 'shout', quoteSw: 'Mheshimiwa Hakimu, PINGAMIZI!' },
      { sw: 'Kusomea Kifungu', en: 'Law Section', pose: 'lecturing', bubbleKind: 'speech', quoteSw: 'Kwa mujibu wa kifungu cha 18, kila mtu ana haki!' },
      { sw: 'Kukimbia Pingu', en: 'Escaping Cuffs', pose: 'running_stride', bubbleKind: 'shout', quoteSw: 'Mimi sio mwizi, wamenisingizia!' },
      { sw: 'Kuomba Dhamana', en: 'Bail Plea', pose: 'begging_lean', bubbleKind: 'speech', quoteSw: 'Mheshimiwa naomba dhamana!' },
      { sw: 'Kufikiri Ushahidi', en: 'Case Review', pose: 'thinking_chin', bubbleKind: 'thought', quoteSw: 'Ushahidi mkuu ulipoteaje ofisini?' },
      { sw: 'Mshangao wa Hukumu', en: 'Verdict Shock', pose: 'surprised_jump', bubbleKind: 'shout', quoteSw: 'Hukumu imetoka haraka hivi?!' },
      { sw: 'Kiti cha Jaji', en: 'Judge Bench', pose: 'boss_sitting', bubbleKind: 'speech', quoteSw: 'Haki haibagui mtu yeyote!' },
      { sw: 'Kula Kiapo', en: 'Sworn Duty', pose: 'salute_proud', bubbleKind: 'speech', quoteSw: 'Nitasema ukweli mtupu!' },
    ],
    props: ['handcuffs', 'sword', 'wooden_chair', 'briefcase', 'satire_banner_label'],
  },
];

function buildCatalogList(): CartoonCatalogEntry[] {
  const entries: CartoonCatalogEntry[] = [];
  let globalIdx = 0;

  // 10 sectors * 108 unique variants per sector = 1,080 distinct hand-drawn cartoon items
  for (let sIdx = 0; sIdx < CARTOON_SECTORS.length; sIdx += 1) {
    const sector = CARTOON_SECTORS[sIdx];
    for (let k = 0; k < 108; k += 1) {
      const role = sector.roles[k % sector.roles.length];
      const action = sector.actions[Math.floor(k / sector.roles.length) % sector.actions.length];
      const variantBatch = Math.floor(k / (sector.roles.length * sector.actions.length)); // 0 or 1+

      const skinObj = SKIN_TONE_PRESETS[(k * 5 + sIdx * 3) % SKIN_TONE_PRESETS.length];
      const hairObj = HAIR_COLOR_PRESETS[(k * 7 + sIdx * 2) % HAIR_COLOR_PRESETS.length];
      const shirtColor = role.shirtPalette[(k + variantBatch) % role.shirtPalette.length];
      const pantsColor = PANTS_PALETTE[(k * 3 + sIdx) % PANTS_PALETTE.length];
      const hairStyle = HAIR_STYLES[(k + variantBatch * 2 + sIdx) % HAIR_STYLES.length];
      const facialExtra = FACIAL_EXTRAS[(k * 3 + variantBatch * 4 + sIdx) % FACIAL_EXTRAS.length];
      const ratioMode = RATIO_MODES[(k + sIdx + variantBatch) % RATIO_MODES.length];
      const mouthExpr = MOUTH_EXPRS[(k * 2 + sIdx) % MOUTH_EXPRS.length];
      const blinkState = BLINK_STATES[(k + variantBatch) % BLINK_STATES.length];
      const glasses = (k + sIdx) % 5 === 0 && facialExtra !== 'shades' && facialExtra !== 'monocle';
      const propId = k % 4 === 0 ? null : sector.props[(k + sIdx) % sector.props.length];

      const seriesTag = variantBatch > 0 ? ` #${variantBatch + 1}` : '';
      const headRxScale = 0.84 + ((k * 13 + sIdx * 5) % 38) / 100; // 0.84..1.21
      const torsoScale = 0.88 + ((k * 17 + sIdx * 3) % 28) / 100; // 0.88..1.15
      const waistScale = 0.86 + ((k * 19 + sIdx * 7) % 64) / 100; // 0.86..1.49 (slim to round boss!)
      const headTiltDeg = ((k * 11 + sIdx * 7) % 25) - 12; // -12..+12 deg
      const outfitStyle = OUTFIT_STYLES[(k + sIdx + variantBatch) % OUTFIT_STYLES.length];
      const noseStyle = NOSE_STYLES[(k * 3 + sIdx) % NOSE_STYLES.length];
      const browMood =
        mouthExpr === 'frown'
          ? 'angry'
          : mouthExpr === 'o_shape'
            ? 'surprised'
            : BROW_MOODS[(k + sIdx) % BROW_MOODS.length];

      entries.push({
        id: `cat_${sector.id}_${globalIdx}`,
        index: globalIdx,
        sector: sector.id,
        sectorLabelSw: sector.labelSw,
        sectorLabelEn: sector.labelEn,
        titleSw: `${role.sw}: ${action.sw}${seriesTag}`,
        titleEn: `${role.en}: ${action.en}${seriesTag}`,
        badgeText: role.badge,
        speechText: action.quoteSw,
        bubbleKind: action.bubbleKind,
        ratioMode,
        pose: action.pose,
        hairStyle,
        hatStyle: role.hat,
        facialExtra,
        outfitStyle,
        noseStyle,
        browMood,
        mouthExpr,
        blinkState,
        glasses,
        skinColor: skinObj.hex,
        hairColor: hairObj.hex,
        shirtColor,
        pantsColor,
        propId,
        headRxScale,
        torsoScale,
        waistScale,
        headTiltDeg,
      });
      globalIdx += 1;
    }
  }
  return entries;
}

export const CARTOON_CATALOG_1080: CartoonCatalogEntry[] = buildCatalogList();

export function searchCartoonCatalog(
  query: string,
  sector: CartoonSectorId,
  page: number,
  pageSize = 24
): { items: CartoonCatalogEntry[]; total: number; totalPages: number } {
  const q = query.trim().toLowerCase();
  const filtered = CARTOON_CATALOG_1080.filter((e) => {
    if (sector !== 'all' && e.sector !== sector) return false;
    if (!q) return true;
    return (
      e.titleSw.toLowerCase().includes(q) ||
      e.titleEn.toLowerCase().includes(q) ||
      e.badgeText.toLowerCase().includes(q) ||
      e.speechText.toLowerCase().includes(q) ||
      e.sectorLabelSw.toLowerCase().includes(q) ||
      e.sectorLabelEn.toLowerCase().includes(q)
    );
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const items = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
  return { items, total: filtered.length, totalPages };
}

function applyPoseToRig(rig: AnatomyRig, pose: CartoonPosePreset): AnatomyRig {
  let r = { ...rig };
  const s = r.torsoLen / 160;
  if (pose === 'pointing_up') {
    r = solveJointDragWithConstraints(r, 'rWrist', r.rShoulder.x + 86 * s, r.headCy - 45 * s);
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 24 * s, r.pelvis.y - 10 * s);
  } else if (pose === 'megaphone_shout') {
    r = solveJointDragWithConstraints(r, 'rWrist', r.headCx + 68 * s, r.headCy + 28 * s);
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 56 * s, r.headCy + 42 * s);
  } else if (pose === 'cheering_both' || pose === 'surprised_jump') {
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 78 * s, r.headCy - 52 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.rShoulder.x + 78 * s, r.headCy - 52 * s);
    if (pose === 'surprised_jump') {
      r = solveJointDragWithConstraints(r, 'lAnkle', r.lHip.x - 52 * s, r.pelvis.y + 150 * s);
      r = solveJointDragWithConstraints(r, 'rAnkle', r.rHip.x + 52 * s, r.pelvis.y + 150 * s);
    }
  } else if (pose === 'begging_lean') {
    r.headTiltDeg = -10;
    r = solveJointDragWithConstraints(r, 'lWrist', r.pelvis.x - 16 * s, r.neck.y + 52 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.pelvis.x + 16 * s, r.neck.y + 52 * s);
    r = solveJointDragWithConstraints(r, 'lKnee', r.lHip.x - 42 * s, r.pelvis.y + 82 * s);
    r = solveJointDragWithConstraints(r, 'rKnee', r.rHip.x + 42 * s, r.pelvis.y + 82 * s);
  } else if (pose === 'thinking_chin') {
    r = solveJointDragWithConstraints(r, 'rWrist', r.headCx + 14 * s, r.headCy + r.headRy * 0.85);
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 16 * s, r.pelvis.y - 8 * s);
  } else if (pose === 'running_stride') {
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 90 * s, r.neck.y + 20 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.rShoulder.x + 88 * s, r.pelvis.y - 25 * s);
    r = solveJointDragWithConstraints(r, 'lAnkle', r.lHip.x - 86 * s, r.pelvis.y + 178 * s);
    r = solveJointDragWithConstraints(r, 'rAnkle', r.rHip.x + 92 * s, r.pelvis.y + 162 * s);
  } else if (pose === 'boss_sitting') {
    r = solveJointDragWithConstraints(r, 'lKnee', r.lHip.x - 68 * s, r.pelvis.y + 16 * s);
    r = solveJointDragWithConstraints(r, 'rKnee', r.rHip.x + 92 * s, r.pelvis.y - 12 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.rShoulder.x + 65 * s, r.neck.y + 15 * s);
  } else if (pose === 'lecturing') {
    r = solveJointDragWithConstraints(r, 'lWrist', r.lShoulder.x - 85 * s, r.neck.y - 10 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.rShoulder.x + 62 * s, r.neck.y + 42 * s);
  } else if (pose === 'crossed_arms') {
    r = solveJointDragWithConstraints(r, 'lWrist', r.pelvis.x + 36 * s, r.neck.y + 58 * s);
    r = solveJointDragWithConstraints(r, 'rWrist', r.pelvis.x - 36 * s, r.neck.y + 52 * s);
  } else if (pose === 'salute_proud') {
    r = solveJointDragWithConstraints(r, 'rWrist', r.headCx + r.headRx * 0.9, r.headCy - r.headRy * 0.4);
  }
  return r;
}

/** Instantiate any of the 1,080 catalog entries directly onto the active 2D canvas as fully editable Rig + Props + Bubble */
export function instantiateCatalogEntryOnCanvas(
  entry: CartoonCatalogEntry,
  canvasW: number,
  canvasH: number,
  offsetSlot = 0
): {
  rig: AnatomyRig;
  vectors: StudioVectorObject[];
  texts: StudioTextObject[];
  bubble: CartoonBubble;
} {
  const baseStyle = entry.ratioMode === 'chibi_1_4' ? 'funny' : 'male';
  let rig = createDefaultAnatomyRig(canvasW, canvasH, baseStyle);

  // Place side-by-side cleanly when user adds multiple characters!
  const xOffsetPct = offsetSlot === 0 ? 0 : offsetSlot % 2 === 1 ? -0.24 : 0.24;
  if (xOffsetPct !== 0) {
    rig = solveJointDragWithConstraints(rig, 'pelvis', rig.pelvis.x + canvasW * xOffsetPct, rig.pelvis.y);
  }

  rig.id = `rig_cat_${entry.index}_${Date.now()}`;
  rig.ratioMode = entry.ratioMode;
  rig.headRx = Math.round(rig.headRx * entry.headRxScale);
  rig.headRy = Math.round(rig.headRy * entry.headRxScale);
  rig.torsoLen = Math.round(rig.torsoLen * entry.torsoScale);
  rig.waistWidth = Math.round(rig.waistWidth * entry.waistScale);
  rig.shoulderWidth = Math.round(rig.shoulderWidth * (0.9 + (entry.waistScale - 1) * 0.45));
  rig.headTiltDeg = entry.headTiltDeg;
  rig.hairStyle = entry.hairStyle;
  rig.hatStyle = entry.hatStyle;
  rig.facialExtra = entry.facialExtra;
  rig.outfitStyle = entry.outfitStyle;
  rig.noseStyle = entry.noseStyle;
  rig.browMood = entry.browMood;
  rig.mouthExpr = entry.mouthExpr;
  rig.blinkState = entry.blinkState;
  rig.glasses = entry.glasses;
  rig.skinColor = entry.skinColor;
  rig.hairColor = entry.hairColor;
  rig.shirtColor = entry.shirtColor;
  rig.pantsColor = entry.pantsColor;
  rig.outlineWidth = 5;
  rig.handDrawnWobble = 1;
  rig.nameLabel = entry.badgeText;

  rig = applyPoseToRig(rig, entry.pose);

  const vectors: StudioVectorObject[] = [];
  const texts: StudioTextObject[] = [];

  if (entry.propId) {
    const propX = entry.propId === 'wooden_chair' ? rig.pelvis.x : rig.rWrist.x + 28;
    const propY = entry.propId === 'wooden_chair' ? rig.pelvis.y + 42 : rig.rWrist.y - 10;
    const builtProp = instantiateCartoonProp(
      entry.propId,
      'ink',
      'layer_text_fx',
      propX,
      propY,
      entry.badgeText
    );
    vectors.push(...builtProp.vectors);
    texts.push(...builtProp.texts);
  }

  // Always add an editable Satire/Sector role label under their feet if not already banner prop
  if (entry.propId !== 'satire_banner_label') {
    const badge = instantiateCartoonProp(
      'satire_banner_label',
      'ink',
      'layer_text_fx',
      rig.pelvis.x,
      Math.min(canvasH - 46, Math.max(rig.lAnkle.y, rig.rAnkle.y) + 56),
      entry.badgeText
    );
    vectors.push(...badge.vectors);
    texts.push(...badge.texts);
  }

  const bubbleXPct = Math.max(18, Math.min(82, (rig.headCx / Math.max(1, canvasW)) * 100 + (offsetSlot === 0 ? 18 : 0)));
  const bubble: CartoonBubble = {
    id: `bbl_cat_${entry.index}_${Date.now()}`,
    kind: entry.bubbleKind,
    text: entry.speechText,
    xPct: bubbleXPct,
    yPct: Math.max(14, Math.min(34, ((rig.headCy - rig.headRy * 1.9) / Math.max(1, canvasH)) * 100)),
    widthPct: 36,
    fontSize: 24,
    tailSide: offsetSlot % 2 === 1 ? 'right' : 'left',
    bgColor: entry.bubbleKind === 'shout' ? '#FEF08A' : entry.bubbleKind === 'banner' ? '#0E2640' : '#FFFFFF',
    textColor: entry.bubbleKind === 'banner' ? '#FFFFFF' : '#0F172A',
  };

  return { rig, vectors, texts, bubble };
}

/** Super-lightweight SVG data URL generator for instant crisp hand-drawn catalog thumbnails */
export function renderCatalogEntrySvg(entry: CartoonCatalogEntry): string {
  const rx = Math.round(17 * entry.headRxScale);
  const ry = Math.round(19 * entry.headRxScale);
  const tilt = entry.headTiltDeg;
  const cx = 56;
  const cy = 42;

  const armPaths: Record<CartoonPosePreset, string> = {
    pointing_up: 'M 42 74 L 28 95 M 70 74 L 92 36',
    megaphone_shout: 'M 42 74 L 26 60 M 70 74 L 84 48',
    cheering_both: 'M 42 74 L 22 36 M 70 74 L 90 36',
    begging_lean: 'M 42 74 L 50 86 M 70 74 L 62 86',
    thinking_chin: 'M 42 74 L 30 96 M 70 74 L 64 58',
    running_stride: 'M 42 74 L 20 62 M 70 74 L 92 84',
    boss_sitting: 'M 42 74 L 26 88 M 70 74 L 88 78',
    lecturing: 'M 42 74 L 18 54 M 70 74 L 84 92',
    crossed_arms: 'M 42 74 L 68 84 M 70 74 L 44 82',
    holding_prop: 'M 42 74 L 30 92 M 70 74 L 88 64',
    surprised_jump: 'M 42 74 L 20 34 M 70 74 L 92 34',
    salute_proud: 'M 42 74 L 30 94 M 70 74 L 74 34',
  };

  const legSvg =
    entry.pose === 'running_stride'
      ? `<path d="M 46 98 L 30 118 M 66 98 L 84 114" stroke="#0F172A" stroke-width="9" stroke-linecap="round"/><path d="M 46 98 L 30 118 M 66 98 L 84 114" stroke="${entry.pantsColor}" stroke-width="5" stroke-linecap="round"/>`
      : entry.pose === 'boss_sitting'
        ? `<path d="M 46 98 L 34 106 L 34 119 M 66 98 L 80 105 L 82 119" stroke="#0F172A" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M 46 98 L 34 106 L 34 119 M 66 98 L 80 105 L 82 119" stroke="${entry.pantsColor}" stroke-width="5" stroke-linecap="round" fill="none"/>`
        : `<path d="M 46 98 L 43 120 M 66 98 L 69 120" stroke="#0F172A" stroke-width="9" stroke-linecap="round"/><path d="M 46 98 L 43 120 M 66 98 L 69 120" stroke="${entry.pantsColor}" stroke-width="5" stroke-linecap="round"/>`;

  let hatSvg = '';
  if (entry.hatStyle === 'crown') {
    hatSvg = `<polygon points="${cx - 12},${cy - ry + 2} ${cx - 15},${cy - ry - 12} ${cx - 5},${cy - ry - 4} ${cx},${cy - ry - 15} ${cx + 5},${cy - ry - 4} ${cx + 15},${cy - ry - 12} ${cx + 12},${cy - ry + 2}" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hatStyle === 'grad_cap') {
    hatSvg = `<polygon points="${cx},${cy - ry - 13} ${cx + 22},${cy - ry - 3} ${cx},${cy - ry + 4} ${cx - 22},${cy - ry - 3}" fill="#0F172A" stroke="#334155" stroke-width="1"/><line x1="${cx + 18}" y1="${cy - ry - 3}" x2="${cx + 20}" y2="${cy - ry + 8}" stroke="#F59E0B" stroke-width="2"/>`;
  } else if (entry.hatStyle === 'hard_hat') {
    hatSvg = `<path d="M ${cx - 18} ${cy - ry + 4} A 18 14 0 0 1 ${cx + 18} ${cy - ry + 4} Z" fill="#F59E0B" stroke="#0F172A" stroke-width="2"/><line x1="${cx - 21}" y1="${cy - ry + 4}" x2="${cx + 21}" y2="${cy - ry + 4}" stroke="#0F172A" stroke-width="2.5"/>`;
  } else if (entry.hatStyle === 'chef_hat') {
    hatSvg = `<rect x="${cx - 13}" y="${cy - ry - 12}" width="26" height="14" rx="5" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hatStyle === 'kofia') {
    hatSvg = `<rect x="${cx - 13}" y="${cy - ry - 8}" width="26" height="10" rx="3" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hatStyle === 'headscarf') {
    hatSvg = `<ellipse cx="${cx}" cy="${cy - 3}" rx="${rx + 4}" ry="${ry + 3}" fill="${entry.shirtColor}" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hatStyle === 'doctor_mirror') {
    hatSvg = `<line x1="${cx - rx}" y1="${cy - ry + 6}" x2="${cx + rx}" y2="${cy - ry + 6}" stroke="#0F172A" stroke-width="2.4"/><circle cx="${cx}" cy="${cy - ry + 5}" r="6" fill="#E2E8F0" stroke="#0F172A" stroke-width="2"/><circle cx="${cx}" cy="${cy - ry + 5}" r="2" fill="#0F172A"/>`;
  } else if (entry.hatStyle === 'cap' || entry.hatStyle === 'helmet') {
    hatSvg = `<path d="M ${cx - 17} ${cy - ry + 4} A 17 12 0 0 1 ${cx + 17} ${cy - ry + 4} Z" fill="${entry.hatStyle === 'helmet' ? '#1D4ED8' : '#0E2640'}" stroke="#0F172A" stroke-width="2"/><path d="M ${cx + 4} ${cy - ry + 4} L ${cx + 24} ${cy - ry + 6}" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>`;
  }

  let hairSvg = '';
  if (entry.hairStyle === 'afro') {
    hairSvg = `<circle cx="${cx}" cy="${cy - 8}" r="${rx + 6}" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hairStyle === 'spiky') {
    hairSvg = `<polygon points="${cx - 15},${cy - 8} ${cx - 10},${cy - ry - 9} ${cx},${cy - ry - 13} ${cx + 10},${cy - ry - 9} ${cx + 15},${cy - 8}" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hairStyle === 'bob') {
    hairSvg = `<path d="M ${cx - rx - 4} ${cy + 8} Q ${cx - rx - 5} ${cy - ry - 5} ${cx} ${cy - ry - 5} Q ${cx + rx + 5} ${cy - ry - 5} ${cx + rx + 4} ${cy + 8} Z" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="2"/>`;
  } else if (entry.hairStyle === 'bald_sides') {
    hairSvg = `<circle cx="${cx - rx}" cy="${cy - 2}" r="4.5" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="1.5"/><circle cx="${cx + rx}" cy="${cy - 2}" r="4.5" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="1.5"/>`;
  } else if (entry.hairStyle === 'short') {
    hairSvg = `<path d="M ${cx - rx} ${cy - 4} A ${rx} ${ry * 0.72} 0 0 1 ${cx + rx} ${cy - 4} Z" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="2"/>`;
  }

  const browSvg =
    entry.browMood === 'angry'
      ? `<line x1="${cx - 11}" y1="${cy - 9}" x2="${cx - 3}" y2="${cy - 6}" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/><line x1="${cx + 11}" y1="${cy - 9}" x2="${cx + 3}" y2="${cy - 6}" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>`
      : entry.browMood === 'worried'
        ? `<line x1="${cx - 11}" y1="${cy - 6}" x2="${cx - 3}" y2="${cy - 9}" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/><line x1="${cx + 11}" y1="${cy - 6}" x2="${cx + 3}" y2="${cy - 9}" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>`
        : '';

  const mouthSvg =
    entry.facialExtra === 'grin_teeth'
      ? `<path d="M ${cx - 9} ${cy + 7} Q ${cx} ${cy + 14} ${cx + 9} ${cy + 7} Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>`
      : entry.mouthExpr === 'open_talk'
        ? `<ellipse cx="${cx}" cy="${cy + 9}" rx="6" ry="4" fill="#991B1B" stroke="#0F172A" stroke-width="1.8"/>`
        : entry.mouthExpr === 'o_shape'
          ? `<circle cx="${cx}" cy="${cy + 9}" r="4" fill="#991B1B" stroke="#0F172A" stroke-width="1.8"/>`
          : entry.mouthExpr === 'frown'
            ? `<path d="M ${cx - 7} ${cy + 12} Q ${cx} ${cy + 6} ${cx + 7} ${cy + 12}" fill="none" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>`
            : `<path d="M ${cx - 7} ${cy + 8} Q ${cx} ${cy + 13} ${cx + 7} ${cy + 8}" fill="none" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>`;

  const mustacheSvg =
    entry.facialExtra === 'mustache'
      ? `<path d="M ${cx - 9} ${cy + 6} Q ${cx} ${cy + 2} ${cx + 9} ${cy + 6}" fill="none" stroke="${entry.hairColor}" stroke-width="3.2" stroke-linecap="round"/>`
      : entry.facialExtra === 'beard'
        ? `<path d="M ${cx - 11} ${cy + 6} Q ${cx} ${cy + 20} ${cx + 11} ${cy + 6} Z" fill="${entry.hairColor}" stroke="#0F172A" stroke-width="1.4"/>`
        : '';

  const eyeExtra =
    entry.glasses || entry.facialExtra === 'shades'
      ? `<rect x="${cx - 12}" y="${cy - 5}" width="10" height="7" rx="1.5" fill="${entry.facialExtra === 'shades' ? '#0F172A' : '#FFFFFF'}" stroke="#0F172A" stroke-width="1.8"/><rect x="${cx + 2}" y="${cy - 5}" width="10" height="7" rx="1.5" fill="${entry.facialExtra === 'shades' ? '#0F172A' : '#FFFFFF'}" stroke="#0F172A" stroke-width="1.8"/><line x1="${cx - 2}" y1="${cy - 2}" x2="${cx + 2}" y2="${cy - 2}" stroke="#0F172A" stroke-width="1.6"/>`
      : `<circle cx="${cx - 6}" cy="${cy - 2}" r="3.5" fill="#FFF" stroke="#0F172A" stroke-width="1.5"/><circle cx="${cx - 6}" cy="${cy - 2}" r="1.6" fill="#0F172A"/><circle cx="${cx + 6}" cy="${cy - 2}" r="3.5" fill="#FFF" stroke="#0F172A" stroke-width="1.5"/><circle cx="${cx + 6}" cy="${cy - 2}" r="1.6" fill="#0F172A"/>`;

  const waistW = Math.round(14 * entry.waistScale);
  const outfitSvg =
    entry.outfitStyle === 'suit_tie'
      ? `<polygon points="${cx - 6},68 ${cx + 6},68 ${cx},85" fill="#FFFFFF"/><polygon points="${cx - 2},72 ${cx + 2},72 ${cx + 3},93 ${cx},97 ${cx - 3},93" fill="#DC2626"/>`
      : entry.outfitStyle === 'coat'
        ? `<polygon points="${cx - 7},68 ${cx + 7},68 ${cx},88" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2"/>`
        : entry.outfitStyle === 'apron'
          ? `<rect x="${cx - 9}" y="75" width="18" height="22" rx="3" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2"/>`
          : '';

  // Sector-distinct background cue & hand prop so every category is unmistakable
  const sectorCueMap: Record<Exclude<CartoonSectorId, 'all'>, { bg: string; prop: string }> = {
    siasa: {
      bg: '#F8FAFC',
      prop: `<polygon points="88,42 104,35 104,55 88,48" fill="#F59E0B" stroke="#0F172A" stroke-width="1.8"/><rect x="8" y="14" width="22" height="14" rx="2" fill="#DC2626" stroke="#0F172A" stroke-width="1.5"/><line x1="12" y1="21" x2="26" y2="21" stroke="#FFFFFF" stroke-width="2"/>`,
    },
    elimu: {
      bg: '#F0F9FF',
      prop: `<rect x="6" y="12" width="28" height="20" rx="2" fill="#14532D" stroke="#78350F" stroke-width="2.2"/><line x1="11" y1="20" x2="29" y2="20" stroke="#FEF08A" stroke-width="1.6"/><rect x="86" y="48" width="18" height="14" rx="2" fill="#2563EB" stroke="#0F172A" stroke-width="1.6"/><line x1="95" y1="48" x2="95" y2="62" stroke="#FFFFFF" stroke-width="1.4"/>`,
    },
    afya: {
      bg: '#ECFDF5',
      prop: `<rect x="8" y="12" width="20" height="20" rx="4" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.8"/><path d="M 18 16 L 18 28 M 12 22 L 24 22" stroke="#DC2626" stroke-width="3.2" stroke-linecap="round"/><path d="M 46 68 Q 56 84 66 68" fill="none" stroke="#0F172A" stroke-width="2"/><circle cx="66" cy="76" r="3" fill="#94A3B8" stroke="#0F172A" stroke-width="1.2"/>`,
    },
    uchumi: {
      bg: '#FFFBEB',
      prop: `<circle cx="96" cy="24" r="9" fill="#FACC15" stroke="#0F172A" stroke-width="1.8"/><text x="96" y="28" font-family="sans-serif" font-size="10" font-weight="900" fill="#0F172A" text-anchor="middle">$</text><rect x="8" y="54" width="20" height="14" rx="2" fill="#78350F" stroke="#0F172A" stroke-width="1.6"/><line x1="14" y1="54" x2="22" y2="54" stroke="#FACC15" stroke-width="2.5"/>`,
    },
    kilimo: {
      bg: '#F0FDF4',
      prop: `<circle cx="94" cy="18" r="8" fill="#FDE047" stroke="#CA8A04" stroke-width="1.5"/><path d="M 10 30 Q 16 14 26 22 Q 20 34 10 30 Z" fill="#16A34A" stroke="#0F172A" stroke-width="1.6"/><line x1="16" y1="30" x2="16" y2="42" stroke="#14532D" stroke-width="2"/>`,
    },
    teknolojia: {
      bg: '#EEF2FF',
      prop: `<rect x="86" y="40" width="18" height="26" rx="3" fill="#0F172A" stroke="#38BDF8" stroke-width="1.5"/><rect x="89" y="44" width="12" height="16" fill="#38BDF8"/><path d="M 11 24 A 10 10 0 0 1 25 24 M 14 28 A 6 6 0 0 1 22 28" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round"/><circle cx="18" cy="32" r="2" fill="#2563EB"/>`,
    },
    michezo: {
      bg: '#FEF2F2',
      prop: `<circle cx="94" cy="54" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/><polygon points="94,49 98,52 96,57 92,57 90,52" fill="#0F172A"/><path d="M 12 14 L 24 14 L 22 24 L 14 24 Z" fill="#FACC15" stroke="#0F172A" stroke-width="1.6"/><rect x="16" y="24" width="4" height="6" fill="#0F172A"/>`,
    },
    jamii: {
      bg: '#FFF7ED',
      prop: `<polygon points="8,24 19,12 30,24" fill="#EA580C" stroke="#0F172A" stroke-width="1.6"/><rect x="11" y="24" width="16" height="11" fill="#FDBA74" stroke="#0F172A" stroke-width="1.6"/><path d="M 94 26 C 90 21 84 25 94 34 C 104 25 98 21 94 26 Z" fill="#E11D48" stroke="#0F172A" stroke-width="1.2"/>`,
    },
    usafiri: {
      bg: '#F0F9FF',
      prop: `<circle cx="94" cy="56" r="9" fill="#334155" stroke="#0F172A" stroke-width="2"/><circle cx="94" cy="56" r="3.5" fill="#E2E8F0"/><polygon points="10,32 18,12 26,32" fill="#F97316" stroke="#0F172A" stroke-width="1.5"/>`,
    },
    sheria: {
      bg: '#F8FAFC',
      prop: `<line x1="18" y1="12" x2="18" y2="34" stroke="#0F172A" stroke-width="2"/><line x1="8" y1="16" x2="28" y2="16" stroke="#0F172A" stroke-width="2"/><polygon points="5,24 11,24 8,16" fill="#FACC15" stroke="#0F172A" stroke-width="1.2"/><polygon points="25,24 31,24 28,16" fill="#FACC15" stroke="#0F172A" stroke-width="1.2"/><rect x="86" y="42" width="16" height="9" rx="2" fill="#78350F" stroke="#0F172A" stroke-width="1.5"/>`,
    },
  };
  const cue = sectorCueMap[entry.sector];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 128" width="112" height="128">
    <rect width="112" height="128" rx="10" fill="${cue.bg}"/>
    ${cue.prop}
    ${legSvg}
    <path d="${armPaths[entry.pose]}" stroke="#0F172A" stroke-width="8" stroke-linecap="round" fill="none"/>
    <path d="${armPaths[entry.pose]}" stroke="${entry.skinColor}" stroke-width="4" stroke-linecap="round" fill="none"/>
    <polygon points="40,68 72,68 ${cx + waistW},100 ${cx - waistW},100" fill="${entry.shirtColor}" stroke="#0F172A" stroke-width="2.6" stroke-linejoin="round"/>
    ${outfitSvg}
    <g transform="rotate(${tilt} ${cx} ${cy})">
      ${hairSvg}
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${entry.skinColor}" stroke="#0F172A" stroke-width="2.6"/>
      ${browSvg}
      ${eyeExtra}
      ${mustacheSvg}
      ${mouthSvg}
      ${hatSvg}
    </g>
    <rect x="6" y="106" width="100" height="18" rx="4" fill="#0E2640"/>
    <text x="56" y="118" font-family="sans-serif" font-size="8.5" font-weight="900" fill="#FFFFFF" text-anchor="middle">${entry.badgeText.slice(0, 14)}</text>
  </svg>`;
}
