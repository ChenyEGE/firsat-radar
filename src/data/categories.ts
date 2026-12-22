/**
 * Fırsat ürünlerinin ana kategorileri.
 *
 * Kaynak siteler yüzlerce alt kategori döndürüyor (Epey: "Klavye ve Mouse", "İşlemci Soğutucu",
 * "Uyku Tulumu"…; Akakçe: "Saç Düzleştirici", "Taşınabilir Güç Kaynağı"…). Kullanıcının
 * gezinebileceği sabit ana kategoriler için alt kategoriler anahtar kelimeyle eşlenir.
 * Kartta küçük yazıyla alt kategori (Televizyon, Kulaklık…) görünmeye devam eder.
 */

export type MainCategory =
  | 'Elektronik'
  | 'Bilgisayar & Oyun'
  | 'Ev & Yaşam'
  | 'Moda & Aksesuar'
  | 'Kozmetik & Bakım'
  | 'Spor & Outdoor'
  | 'Bebek'
  | 'Oyuncak & Hobi'
  | 'Süpermarket'
  | 'Evcil Hayvan'
  | 'Yapı Market & Oto'
  | 'Kitap & Ofis'
  | 'Diğer'

/** Sıra önemli: ilk eşleşen kazanır (özel kurallar üstte). */
const RULES: [MainCategory, string[]][] = [
  [
    'Bilgisayar & Oyun',
    [
      'bilgisayar', 'laptop', 'dizüstü', 'masaüstü', 'monitör', 'monitor', 'klavye', 'mouse', 'fare', 'mouse pad',
      'işlemci', 'anakart', 'ekran kartı', 'ram', 'bellek', 'ssd', 'hdd', 'disk', 'bilgisayar kasası', 'kasa',
      'soğutucu', 'usb hub', 'usb', 'yazıcı', 'tarayıcı', 'router', 'modem', 'ağ', 'switch', 'oyun kolu', 'gamepad',
      'oyun konsolu', 'konsol', 'playstation', 'xbox', 'nintendo', 'oyuncu', 'gaming', 'çalışma koltuğu', 'g213',
      'webcam', 'kamera', 'mikrofon', 'stream', 'tablet kılıfı', 'laptop çantası', 'bilgisayar çantası',
    ],
  ],
  [
    'Elektronik',
    [
      'telefon', 'cep telefonu', 'akıllı saat', 'kol saati', 'saat', 'kulaklık', 'kulak içi', 'kulak üstü', 'hoparlör',
      'ses sistemi', 'sesbar', 'soundbar', 'televizyon', 'tv', 'projektör', 'powerbank', 'taşınabilir güç',
      'şarj', 'kablo', 'batarya', 'pil', 'dönüştürücü', 'adaptör', 'hafıza kartı', 'bellek kartı', 'sd kart', 'usb bellek',
      'flash bellek', 'drone', 'aksiyon kamera', 'fotoğraf makinesi', 'radyo', 'telsiz', 'uydu', 'alıcı', 'akım korumalı',
      'priz', 'güvenlik kamerası', 'ip kamera', 'akıllı ev', 'akıllı priz', 'akıllı ampul', 'e-kitap', 'tablet',
      'eğlence', 'oyun', 'kumanda', 'mikrofon',
    ],
  ],
  [
    'Kozmetik & Bakım',
    [
      'parfüm', 'koku', 'deodorant', 'ruj', 'makyaj', 'fondöten', 'maskara', 'far', 'allık', 'oje', 'oje', 'saç boyası',
      'şampuan', 'saç kremi', 'saç bakım', 'saç şekillendirici', 'saç düzleştirici', 'saç kurutma', 'fön', 'tarak', 'fırça',
      'diş macunu', 'diş fırçası', 'diş bakımı', 'ağız bakım', 'duş jeli', 'vücut', 'cilt bakım', 'yüz', 'serum', 'krem',
      'güneş kremi', 'temizleyici', 'tonik', 'maske', 'tıraş', 'epilasyon', 'ağda', 'manikür', 'pedikür', 'kozmetik',
      'kişisel bakım', 'hijyen', 'ıslak mendil', 'kolonya', 'el kremi', 'dudak', 'bebek yağı',
    ],
  ],
  [
    'Spor & Outdoor',
    [
      'spor', 'fitness', 'dambıl', 'halter', 'ağırlık', 'matara', 'termos', 'bisiklet', 'scooter', 'kaykay', 'kask',
      'kamp', 'çadır', 'uyku tulumu', 'outdoor', 'doğa', 'balıkçılık', 'olta', 'piknik', 'yürüyüş', 'paten', 'kondisyon',
      'crossfit', 'yoga', 'pilates', 'forma', 'top', 'raket', 'tenis', 'basketbol', 'futbol', 'voleybol', 'yüzme',
      'deniz', 'plaj', 'havuz', 'egzersiz', 'protein', 'takviye', 'sporcu', 'antrenman',
    ],
  ],
  [
    'Moda & Aksesuar',
    [
      'ayakkabı', 'bot', 'çizme', 'sandalet', 'terlik', 'çorap', 'giyim', 'elbise',
      'gömlek', 'tişört', 'tshirt', 'pantolon', 'jean', 'kot', 'kazak', 'sweatshirt', 'mont', 'kaban', 'ceket', 'kürk',
      'hırka', 'şort', 'eşofman', 'iç giyim', 'iç çamaşır', 'pijama', 'gecelik', 'kemer', 'çanta', 'cüzdan', 'valiz',
      'bavul', 'seyahat', 'gözlük', 'güneş gözlüğü', 'şapka', 'atkı', 'bere', 'eldiven', 'takı', 'kolye', 'yüzük',
      'küpe', 'bileklik', 'aksesuar', 'moda', 'kravat', 'papyon', 'şal', 'kot ceket', 'süet',
    ],
  ],
  [
    'Bebek',
    [
      'bebek', 'oto koltuğu', 'puset', 'mama sandalyesi', 'biberon', 'emzik', 'bez', 'bebek bezi', 'bebek maması',
      'bebek arabası', 'park yatak', 'beşik', 'oyun halısı', 'ana kucağı', 'göğüs pompası', 'ateş ölçer', 'çocuk',
    ],
  ],
  [
    'Oyuncak & Hobi',
    [
      'oyuncak', 'lego', 'yapı blok', 'puzzle', 'puzzle', 'kutu oyunu', 'kart oyunu', 'figür', 'model', 'rc', 'müzik aleti',
      'gitar', 'piyano', 'klavye (müzik)', 'davul', 'keman', 'hobi', 'boyama', 'resim', 'el sanatları', 'dikiş', 'örgü',
      'parti', 'balon', 'süsleme', 'yılbaşı', 'hediye', 'koleksiyon', 'pul', 'maket', 'teleskop', 'dürbün', 'metronom',
    ],
  ],
  [
    'Kitap & Ofis',
    [
      'kitap', 'roman', 'defter', 'kalem', 'boya kalemi', 'not defteri', 'ajanda', 'kırtasiye', 'ofis', 'dosya', 'klasör',
      'zımba', 'ataç', 'yapıştırıcı', 'silgi', 'cetvel', 'hesap makinesi', 'masa', 'sandalye', 'çalışma masası',
      'sunum', 'projeksiyon perdesi', 'baskı', 'kağıt', 'etiket', 'mühür',
    ],
  ],
  [
    'Evcil Hayvan',
    [
      'kedi', 'köpek', 'evcil', 'mama kabı', 'tasması', 'tasma', 'kum kabı', 'kedi kumu', 'pet', 'kuş', 'akvaryum',
      'balık yemi', 'hayvan', 'köpek maması', 'kedi maması', 'petshop',
    ],
  ],
  [
    'Yapı Market & Oto',
    [
      'matkap', 'vidalama', 'testere', 'zımpara', 'boya', 'fırça', 'hortum', 'bahçe', 'çim', 'budama', 'merdiven',
      'el aleti', 'alet', 'takım', 'lokma', 'anahtar', 'tornavida', 'çekiç', 'yapı market', 'nalbur', 'kilit', 'menteşe',
      'musluk', 'batarya (musluk)', 'duşakabin', 'klozet', 'lavabo', 'oto', 'araba', 'araç', 'lastik', 'jant', 'motor yağı',
      'akü', 'oto aksesuar', 'jump starter', 'kompresör', 'pompa', 'kamera (araç)', 'bisiklet aksesuarı', 'güvenlik',
    ],
  ],
  [
    'Süpermarket',
    [
      'deterjan', 'yumuşatıcı', 'çamaşır', 'bulaşık', 'temizlik', 'çöp poşeti', 'peçete', 'havlu', 'kağıt havlu', 'gıda',
      'kahve', 'çay', 'zeytin', 'yağ', 'sos', 'baharat', 'çikolata', 'atıştırmalık', 'kraker', 'bisküvi', 'şeker', 'bal',
      'reçel', 'makarna', 'pirinç', 'bakliyat', 'konserve', 'içecek', 'su', 'maden suyu', 'kola', 'meyve suyu', 'bira',
      'şarap', 'süpermarket', 'alkol', 'sigara', 'bebek bezi', 'mama', 'kum', 'poşet', 'folyo', 'streç',
    ],
  ],
  [
    'Ev & Yaşam',
    [
      'ev', 'yaşam', 'mutfak', 'tencere', 'tava', 'bıçak', 'çatal', 'kaşık', 'tabak', 'kase', 'bardak', 'fincan', 'kupa',
      'yemek takımı', 'tepsi', 'rende', 'rende', 'blender', 'mikser', 'tost', 'waffle', 'ızgara', 'kek', 'fırın', 'ocak',
      'davlumbaz', 'buzdolabı', 'bulaşık makinesi', 'çamaşır makinesi', 'kurutma', 'ütü', 'süpürge', 'robot süpürge',
      'halı yıkama', 'vantilatör', 'klima', 'ısıtıcı', 'soğutucu', 'şofben', 'kombi', 'termosifon', 'kahve makinesi',
      'çay makinesi', 'türk kahvesi', 'espresso', 'kettle', 'su ısıtıcı', 'su sebili', 'yılbaşı ağacı', 'lamba', 'aydınlatma',
      'avize', 'abajur', 'aplik', 'masa lambası', 'perde', 'halı', 'kilim', 'yastık', 'yorgan', 'nevresim', 'uyku', 'yatak',
      'baza', 'başlık', 'dolap', 'koltuk', 'kanepe', 'sehpa', 'kitaplık', 'raf', 'askı', 'düzenleyici', 'saklama', 'kutu',
      'ayna', 'çerçeve', 'duvar', 'saat (duvar)', 'dekorasyon', 'mum', 'koku (oda)', 'hava temizleyici', 'nem alma',
      'banyo', 'banyo aksesuar', 'duş', 'bide', 'sprey', 'temizlik seti', 'ütü masası', 'çamaşır ipi', 'mandal', 'süpürgelik',
      'bebek odası', 'yemek', 'sofra', 'termos', 'pipet', 'buz kalıbı', 'kavanoz', 'saklama kabı', 'buzdolabı poşeti',
    ],
  ],
]

/** Türkçe harfleri sadeleştirip küçük harfe çevirir: "Köpek Maması" ≡ "kopek mamasi" */
function fold(s: string): string {
  return s
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
}

const FOLDED_RULES: [MainCategory, string[]][] = RULES.map(([cat, words]) => [cat, words.map((w) => fold(w))])

/** Alt kategori adını ana kategoriye çevirir */
export function mainCategory(raw?: string | null): MainCategory {
  const text = fold(String(raw || ''))
  if (!text || text === 'diğer' || text === 'diger') return 'Diğer'
  for (const [cat, words] of FOLDED_RULES) {
    for (const w of words) {
      if (text.includes(w)) return cat
    }
  }
  return 'Diğer'
}

/** Ana kategori sırası (karo/çip sıralamasında kullanılır) */
export const MAIN_CATEGORY_ORDER: MainCategory[] = [
  'Elektronik',
  'Bilgisayar & Oyun',
  'Ev & Yaşam',
  'Moda & Aksesuar',
  'Kozmetik & Bakım',
  'Spor & Outdoor',
  'Bebek',
  'Oyuncak & Hobi',
  'Süpermarket',
  'Evcil Hayvan',
  'Yapı Market & Oto',
  'Kitap & Ofis',
  'Diğer',
]
