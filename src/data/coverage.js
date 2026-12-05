// Прогноз покрытия по маршруту — эвристика, а не данные операторов.
//
// Логика простая: вышки ставят там, где живут люди, поэтому связь стабильнее
// в городах и на станциях, а на длинных перегонах через леса и степь — хуже.
// Самые рискованные участки: валдайские леса (Чудово—Бологое) и степные
// перегоны Волгоградской области (Алексиково—Филоново—Себряково—Арчеда—Иловля).
// Плотные коридоры Тверь—Москва и Елец—Липецк, наоборот, считаются хорошими.
//
// Ориентир по теме: https://hi-tech.mail.ru/news/111049-pochemu-v-poezde-net-svyazi-i-ne-lovit-internet/
//
// station — оценка на самой станции (стоянка), leg — оценка перегона
// от этой станции до следующей. good | patchy | poor.

export const coverage = {
  'Санкт-Петербург': { station: 'good', stationNote: 'город', leg: 'good', legNote: 'пригород Петербурга' },
  Рябово: { station: 'patchy', stationNote: 'небольшой посёлок', leg: 'good', legNote: 'посёлки вдоль линии' },
  'Чудово-Московское': { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'леса и болота' },
  'Малая Вишера': { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'валдайские леса' },
  Окуловка: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'леса, редкие станции' },
  'Бологое-Московское': { station: 'good', stationNote: 'город', leg: 'good', legNote: 'город и посёлки' },
  'Вышний Волочёк': { station: 'good', stationNote: 'город', leg: 'good', legNote: 'населённая линия' },
  Тверь: { station: 'good', stationNote: 'город', leg: 'good', legNote: 'коридор Тверь — Москва' },
  Лихоборы: { station: 'good', stationNote: 'Москва', leg: 'good', legNote: 'Москва' },
  Москва: { station: 'good', stationNote: 'город', leg: 'good', legNote: 'подмосковный коридор' },
  Ожерелье: { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'Тульская область' },
  Венёв: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'Тульская область' },
  'Узловая-1': { station: 'good', stationNote: 'город', leg: 'good', legNote: 'промышленный район' },
  Жданка: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Волово: { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Ефремов: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'сёла и поля' },
  Становая: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Елец: { station: 'good', stationNote: 'город', leg: 'good', legNote: 'населённый коридор' },
  Липецк: { station: 'good', stationNote: 'город', leg: 'good', legNote: 'город и посёлки' },
  'Грязи-Воронежские': { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'черноземье' },
  Плавица: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'черноземье' },
  Добринка: { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Оборона: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Токаревка: { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Жердевка: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'сёла и поля' },
  Терновка: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Народная: { station: 'patchy', stationNote: 'посёлок', leg: 'patchy', legNote: 'сёла и поля' },
  Грибановка: { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'поля и перелески' },
  '667 км': { station: 'poor', stationNote: 'разъезд в поле', leg: 'good', legNote: 'близ города' },
  Борисоглебск: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'сёла и поля' },
  Поворино: { station: 'good', stationNote: 'город', leg: 'patchy', legNote: 'сёла и поля' },
  Алексиково: { station: 'patchy', stationNote: 'посёлок', leg: 'poor', legNote: 'степь, редкие хутора' },
  Филоново: { station: 'patchy', stationNote: 'посёлок', leg: 'poor', legNote: 'глухая степь' },
  Себряково: { station: 'good', stationNote: 'город', leg: 'poor', legNote: 'степь' },
  Арчеда: { station: 'good', stationNote: 'город', leg: 'poor', legNote: 'степь вдоль Дона' },
  'Иловля-1': { station: 'good', stationNote: 'посёлок', leg: 'patchy', legNote: 'степь, ближе к городу' },
  'Волгоград-1': { station: 'good', stationNote: 'город', leg: null, legNote: null },
};
