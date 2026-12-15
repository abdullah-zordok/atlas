export type Pair = [string, string];
export type Place = {
  name: Pair;
  lat: number;
  lon: number;
  tag: Pair;
  time: number;
  price: number;
};
export type Destination = {
  slug: string;
  name: Pair;
  country: Pair;
  lat: number;
  lon: number;
  desc: Pair;
  days: number;
  level: number;
  type: number;
  places: Place[];
};
const view: Pair = ["Panorama", "إطلالة"],
  art: Pair = ["Arts", "فنون"],
  heritage: Pair = ["Heritage", "تراث"],
  walk: Pair = ["Walk", "تنزّه"],
  beach: Pair = ["Beach", "شاطئ"];
function p(
  en: string,
  ar: string,
  lat: number,
  lon: number,
  tag: Pair,
  time = 60,
  price = 0,
): Place {
  return { name: [en, ar], lat, lon, tag, time, price };
}
export const cities: Destination[] = [
  {
    slug: "paris",
    name: ["Paris", "باريس"],
    country: ["France", "فرنسا"],
    lat: 48.8567,
    lon: 2.3522,
    days: 3,
    level: 3,
    type: 0,
    desc: [
      "Follow the Seine from the towers of Notre-Dame to the Louvre, then catch the last light over the rooftops.",
      "اتبع نهر السين من أبراج نوتردام إلى اللوفر، ثم شاهد ضوء الغروب على أسطح باريس.",
    ],
    places: [
      p("Eiffel Tower", "برج إيفل", 48.8582, 2.2945, view, 90, 40),
      p("Louvre Museum", "متحف اللوفر", 48.8611, 2.3358, art, 150, 25),
      p("Notre-Dame", "نوتردام", 48.8531, 2.35, heritage),
      p("Arc de Triomphe", "قوس النصر", 48.8738, 2.295, view, 45, 15),
    ],
  },
  {
    slug: "cairo",
    name: ["Cairo", "القاهرة"],
    country: ["Egypt", "مصر"],
    lat: 30.0444,
    lon: 31.2358,
    days: 2,
    level: 1,
    type: 0,
    desc: [
      "Start among the limestone monuments of Giza and finish above the bends of the Nile on Gezira Island.",
      "ابدأ بين آثار الجيزة الحجرية واختتم يومك بإطلالة على منعطفات النيل من جزيرة الزمالك.",
    ],
    places: [
      p("Great Pyramid", "الهرم الأكبر", 29.9792, 31.1342, heritage, 90, 20),
      p("Great Sphinx", "أبو الهول", 29.9753, 31.1376, heritage, 45),
      p("Egyptian Museum", "المتحف المصري", 30.0478, 31.2333, art, 120, 12),
      p("Cairo Tower", "برج القاهرة", 30.0458, 31.2244, view, 60, 10),
    ],
  },
  {
    slug: "tokyo",
    name: ["Tokyo", "طوكيو"],
    country: ["Japan", "اليابان"],
    lat: 35.6897,
    lon: 139.6922,
    days: 5,
    level: 2,
    type: 1,
    desc: [
      "Walk the temple streets of Asakusa before seeing Tokyo from above and joining the crowds in Shibuya.",
      "تجوّل بين معابد أساكوسا ثم شاهد طوكيو من الأعلى وانضم إلى حشود شيبويا.",
    ],
    places: [
      p("Tokyo Tower", "برج طوكيو", 35.6586, 139.7456, view, 60, 15),
      p("Sensō-ji", "معبد سينسوجي", 35.7147, 139.7968, heritage),
      p("Shibuya Crossing", "تقاطع شيبويا", 35.6595, 139.7006, walk, 30),
      p("Tokyo Skytree", "طوكيو سكاي تري", 35.7101, 139.8107, view, 90, 25),
    ],
  },
  {
    slug: "sydney",
    name: ["Sydney", "سيدني"],
    country: ["Australia", "أستراليا"],
    lat: -33.8678,
    lon: 151.21,
    days: 4,
    level: 3,
    type: 2,
    desc: [
      "Trace the harbour from the sails of the Opera House to the bridge, then make time for the surf at Bondi.",
      "تتبّع المرفأ من أشرعة دار الأوبرا إلى الجسر وخصّص وقتًا لأمواج بونداي.",
    ],
    places: [
      p("Opera House", "دار الأوبرا", -33.8568, 151.2151, art, 90, 30),
      p("Harbour Bridge", "جسر الميناء", -33.8522, 151.2106, walk),
      p("Bondi Beach", "شاطئ بونداي", -33.8911, 151.2742, beach, 120),
      p("Darling Harbour", "دارلينغ هاربور", -33.8723, 151.199, walk, 75),
    ],
  },
  {
    slug: "new-york",
    name: ["New York", "نيويورك"],
    country: ["United States", "الولايات المتحدة"],
    lat: 40.7128,
    lon: -74.0061,
    days: 5,
    level: 3,
    type: 1,
    desc: [
      "Frame Manhattan from the water, cross the Brooklyn Bridge and stay out for the lights of Times Square.",
      "تأمل مانهاتن من الماء واعبر جسر بروكلين وانتظر أضواء تايمز سكوير.",
    ],
    places: [
      p(
        "Empire State Building",
        "إمباير ستيت",
        40.7483,
        -73.9856,
        view,
        90,
        45,
      ),
      p(
        "Statue of Liberty",
        "تمثال الحرية",
        40.6892,
        -74.0444,
        heritage,
        150,
        30,
      ),
      p("Times Square", "تايمز سكوير", 40.7575, -73.9858, walk, 45),
      p("Brooklyn Bridge", "جسر بروكلين", 40.7057, -73.9964, walk),
    ],
  },
  {
    slug: "rio",
    name: ["Rio de Janeiro", "ريو دي جانيرو"],
    country: ["Brazil", "البرازيل"],
    lat: -22.9111,
    lon: -43.2056,
    days: 3,
    level: 2,
    type: 2,
    desc: [
      "Look down on the bay from Sugarloaf Mountain and follow the patterned promenade along Copacabana.",
      "أطلّ على الخليج من جبل شوغرلوف وتمشّ على الرصيف المزخرف بمحاذاة كوباكابانا.",
    ],
    places: [
      p(
        "Christ the Redeemer",
        "المسيح الفادي",
        -22.9519,
        -43.2106,
        view,
        90,
        25,
      ),
      p("Sugarloaf Mountain", "جبل شوغرلوف", -22.9494, -43.1567, view, 120, 30),
      p("Copacabana", "كوباكابانا", -22.9669, -43.1806, beach, 120),
      p(
        "Maracanã Stadium",
        "ملعب ماراكانا",
        -22.9122,
        -43.2303,
        heritage,
        60,
        15,
      ),
    ],
  },
  {
    slug: "dubai",
    name: ["Dubai", "دبي"],
    country: ["United Arab Emirates", "الإمارات العربية المتحدة"],
    lat: 25.20472,
    lon: 55.27083,
    days: 3,
    level: 3,
    type: 1,
    desc: [
      "Start at the old fort by Dubai Creek. Follow the changing skyline from the Frame to the spire of Burj Khalifa.",
      "ابدأ عند الحصن القديم قرب خور دبي، ثم تتبّع أفق المدينة من برواز دبي حتى قمة برج خليفة.",
    ],
    places: [
      p("Burj Khalifa", "برج خليفة", 25.1972, 55.2742, view, 90, 45),
      p("Al Fahidi Fort", "حصن الفهيدي", 25.26306, 55.29722, heritage, 35),
      p("Dubai Frame", "برواز دبي", 25.23548, 55.30034, view, 60, 15),
      p(
        "Museum of the Future",
        "متحف المستقبل",
        25.21912,
        55.2821,
        art,
        100,
        35,
      ),
    ],
  },
  {
    slug: "marrakech",
    name: ["Marrakech", "مراكش"],
    country: ["Morocco", "المغرب"],
    lat: 31.63,
    lon: -8.00889,
    days: 3,
    level: 1,
    type: 0,
    desc: [
      "Spend a quiet morning among the palms of Majorelle. Return through the courtyards of Bahia Palace to the evening bustle of Jemaa el-Fnaa.",
      "اقضِ صباحًا هادئًا بين نخيل حديقة ماجوريل، ومرّ بأفنية قصر الباهية قبل أن تدبّ حركة المساء في ساحة جامع الفنا.",
    ],
    places: [
      p("Jemaa el-Fnaa", "ساحة جامع الفنا", 31.62583, -7.98944, walk, 75),
      p("Koutoubia Mosque", "جامع الكتبية", 31.624124, -7.993541, heritage, 30),
      p(
        "Bahia Palace",
        "قصر الباهية",
        31.6215917,
        -7.9822306,
        heritage,
        75,
        10,
      ),
      p("Majorelle Garden", "حديقة ماجوريل", 31.64278, -8.00306, walk, 60, 16),
    ],
  },
  {
    slug: "rome",
    name: ["Rome", "روما"],
    country: ["Italy", "إيطاليا"],
    lat: 41.89333,
    lon: 12.48278,
    days: 4,
    level: 2,
    type: 0,
    desc: [
      "Look up through the open dome of the Pantheon, then follow the sound of water through the lanes around Trevi.",
      "تأمّل السماء من فتحة قبّة البانثيون، ثم تتبّع صوت الماء بين الأزقة المحيطة بنافورة تريفي.",
    ],
    places: [
      p("Colosseum", "الكولوسيوم", 41.8903, 12.4922, heritage, 100, 24),
      p("Trevi Fountain", "نافورة تريفي", 41.90083, 12.48306, walk, 30),
      p("Pantheon", "البانثيون", 41.8986, 12.4768, heritage, 50, 6),
      p("Spanish Steps", "الدرج الإسباني", 41.9061, 12.4828, walk, 35),
    ],
  },
  {
    slug: "lisbon",
    name: ["Lisbon", "لشبونة"],
    country: ["Portugal", "البرتغال"],
    lat: 38.72528,
    lon: -9.15,
    days: 2,
    level: 2,
    type: 2,
    desc: [
      "Follow the Tagus from the stone terraces of Belém to the broad arcades of Praça do Comércio, then climb towards the cathedral.",
      "سر بمحاذاة نهر تاجة من شرفات بيليم الحجرية إلى أروقة ساحة التجارة، ثم اصعد نحو الكاتدرائية.",
    ],
    places: [
      p("Belém Tower", "برج بيليم", 38.69167, -9.21611, view, 60, 12),
      p(
        "Jerónimos Monastery",
        "دير جيرونيموس",
        38.69778,
        -9.20611,
        heritage,
        90,
        15,
      ),
      p("Praça do Comércio", "ساحة التجارة", 38.7075, -9.13639, walk, 40),
      p(
        "Lisbon Cathedral",
        "كاتدرائية لشبونة",
        38.70972,
        -9.13306,
        heritage,
        45,
        5,
      ),
    ],
  },
];
export const city = (slug: string) => cities.find((c) => c.slug === slug)!;
