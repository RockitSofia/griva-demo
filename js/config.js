/*
  НАСТРОЙКИ НА ДЕМОТО
  Салонът „Грива“ е измислен. Оттук идват името, телефонът, услугите с цените,
  работното време и примерните отзиви, които сайтът и панелът показват.

  apiUrl   — остава празен (''): демото няма сървър, всичко се пази само в браузъра.
  services — услугите, времетраенето им в минути и цената. Празна цена ('') се показва като „—“.
*/
window.SALON = {
  apiUrl: '',

  // ПИН за панела на салона (admin.html)
  demoPin: '1234',

  salon: 'Грива',
  hairdresser: 'Ива',
  address: 'ул. „Примерна“ 12',
  city: 'Пловдив',
  phone: '0850 000 001',
  phoneLink: '+359850000001',
  phoneIntl: '+359 850 000 001',   // как се показва на английската страница
  email: 'salon@griva.example',

  currency: '€',
  // minutes е колко заема услугата в графика. Първата услуга е избраната по подразбиране
  // и по нея се показват свободните часове в началото на страницата.
  // name отива в графика и в броенето (на български); en и noteEn се показват на английската страница.
  services: [
    { id: 'women-cut', name: 'Дамско подстригване',  en: 'Women\'s haircut',    note: '',                    minutes: 45,  price: '18' },
    { id: 'men-cut',   name: 'Мъжко подстригване',   en: 'Men\'s haircut',      note: '',                    minutes: 30,  price: '10' },
    { id: 'kids-cut',  name: 'Детско подстригване',  en: 'Children\'s haircut', note: 'до 12 години',        noteEn: 'up to age 12', minutes: 30, price: '8' },
    { id: 'blow-dry',  name: 'Измиване и сешоар',    en: 'Wash and blow-dry',   note: '',                    minutes: 45,  price: '14' },
    { id: 'roots',     name: 'Боядисване на корени', en: 'Root colour',         note: 'с измиване и сешоар', noteEn: 'wash and blow-⁠dry included', minutes: 90, price: '32' },
    { id: 'balayage',  name: 'Балеаж',               en: 'Balayage',            note: 'с тониране и сешоар', noteEn: 'toner and blow-⁠dry included', minutes: 180, price: '85' },
    { id: 'updo',      name: 'Официална прическа',   en: 'Occasion styling',    note: '',                    minutes: 60,  price: '30' }
  ],

  // Всяко десето подстригване е безплатно. Броят се само тези услуги (имената точно като горе).
  loyalty: { every: 10, services: ['Дамско подстригване', 'Мъжко подстригване', 'Детско подстригване'] },

  // Примерни отзиви за лентата „Отзиви“. Докато списъкът е празен, лентата не се показва.
  // nameEn и textEn излизат на английската страница; lang казва на какъв език е отзивът, когато не е български.
  reviews: [
    { name: 'Мария К.', stars: 5, text: 'Показах снимка на каре и излязох точно с такова. Часа си го запазих от телефона за две минути.',
      nameEn: 'Maria K.', textEn: 'I showed a photo of a bob and walked out with exactly that. I booked the appointment on my phone in two minutes.' },
    { name: 'Десислава П.', stars: 5, text: 'Водя и двете деца тук. Идваме в уречения час и не чакаме.',
      nameEn: 'Desislava P.', textEn: 'I bring both my children here. We arrive at the time we booked and never have to wait.' },
    { name: 'Невена Т.', stars: 5, text: 'Балеажът стана по-светъл, без да изсуши косата. Ива ми обясни как да я поддържам вкъщи.',
      nameEn: 'Nevena T.', textEn: 'The balayage came out lighter without drying my hair out. Iva explained how to look after it at home.' },
    { name: 'Георги М.', stars: 5, text: 'Подстригвам се тук всеки месец. Удобно е, че свободните часове се виждат още на сайта.',
      nameEn: 'Georgi M.', textEn: 'I get my hair cut here every month. It helps that you can see the available times right on the site.' },
    { name: 'Anna R.', stars: 5, lang: 'en', text: 'I booked from the English page and got a call back the same morning. Good cut, fair price.' }
  ],

  // Работно време: 0 = неделя, 1 = понеделник … 6 = събота; null = почивен ден.
  // Часовете са в минути от полунощ (540 = 09:00, 1080 = 18:00).
  demoHours: { 0: null, 1: [540, 1080], 2: [540, 1080], 3: [540, 1080], 4: [540, 1080], 5: [540, 1080], 6: [540, 1080] },
  slotStep: 30,      // през колко минути започват часовете
  daysAhead: 31,     // колко дни напред се виждат в календара (около месец)
  minNotice: 60      // минимум минути предварително за записване за днес
};
