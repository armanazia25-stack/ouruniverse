/** The Kazakh text is the key; other languages are looked up here. {0}, {1} are filled in. */
export type Lang = 'kk' | 'ru' | 'en';
export const LANGS: Record<Lang, string> = { kk: 'Қазақша', ru: 'Русский', en: 'English' };

const WORDS: Record<string, [ru: string, en: string]> = {
  'Кім болып кіресің?': ['Кем войдёшь?', 'Who is coming in?'],
  'Қонақ режимі қазір өшірулі. Оны басқару бөлмесінен қосуға болады.': ['Гостевой режим сейчас выключен. Его можно включить в комнате управления.', 'Guest mode is off right now. It can be turned on in the control room.'],
  'Қонақ режимі қосулы: бірінші парольді білген адам PIN-сіз кіреді.': ['Гостевой режим включён: кто знает первый пароль, войдёт без PIN.', 'Guest mode is on: anyone with the first password can enter without a PIN.'],
  'Қонақ режимі өшірулі.': ['Гостевой режим выключен.', 'Guest mode is off.'],
  '{0}: күндері {1}': ['{0}: дней {1}', '{0}: {1} days'], 'Баспалдақпен жоғары көтеріл: әр қабат бір жыл.': ['Поднимайся по лестнице: каждый этаж это один год.', 'Go up the stairs: every floor is one year.'],
  'Бұл жылда әзірге күн жазылмаған.': ['В этом году дней пока нет.', 'No days in this year yet.'], 'Өзгерту': ['Изменить', 'Change'], 'Алып тастау': ['Убрать', 'Remove'],
  '«{0}» алынды.': ['«{0}» убрано.', '“{0}” was removed.'], 'Қайтару': ['Вернуть', 'Undo'], 'Күн қосу': ['Добавить день', 'Add a day'],
  'Күн қосу үшін алдымен өңдеуді қос.': ['Чтобы добавить день, сначала включи редактирование.', 'To add a day, turn editing on first.'],
  'Күні': ['Дата', 'Date'], 'Не болды?': ['Что было?', 'What happened?'], 'Толығырақ (міндетті емес)': ['Подробнее (необязательно)', 'More (optional)'],
  'Фото қойылған': ['Фото добавлено', 'Photo added'], 'Фотосыз да болады': ['Можно и без фото', 'A photo is optional'], 'Қонақ та көрсін': ['Показывать гостям', 'Guests can see it'], 'Сақталып жатыр': ['Сохраняется', 'Saving'],
  'Мұны басқа құрылғыда өзгертіп қойыпты. Жауып, қайта ашып көр.': ['Это уже изменили на другом устройстве. Закрой и открой снова.', 'This was changed on another device. Close it and open it again.'],
  'Мұны біреу алып тастапты. Жауып, қайта ашып көр.': ['Это уже убрали. Закрой и открой снова.', 'This was removed. Close it and open it again.'],
  'Қай саз ойнасын?': ['Какая мелодия?', 'Which tune?'], 'Кешкі саз': ['Вечерняя мелодия', 'Evening tune'], 'Жүрек ырғағы': ['Ритм сердца', 'Heart rhythm'], 'Жұлдыздар': ['Звёзды', 'Stars'], 'Дауысы': ['Громкость', 'Volume'],
  'Музыка осы құрылғыда ғана ойнайды.': ['Музыка играет только на этом устройстве.', 'The music plays only on this device.'],
  'Жасыру': ['Скрыть', 'Hide'], 'Көрсету': ['Показать', 'Show'], 'Жабу': ['Закрыть', 'Close'],
  'Өңдеуді өшіру': ['Выключить редактирование', 'Turn editing off'], 'Өңдеуді қосу': ['Включить редактирование', 'Turn editing on'],
  'Өшіру үшін өңдеу паролін қайта енгіз.': ['Чтобы выключить, введи пароль редактирования ещё раз.', 'Enter the editing password again to turn it off.'],
  '15 минут ештеңе істемесең, режим өздігінен өшеді.': ['Если 15 минут ничего не делать, режим выключится сам.', 'It turns itself off after 15 idle minutes.'],
  'Өңдеу паролі': ['Пароль редактирования', 'Editing password'], 'Өшіру': ['Выключить', 'Turn off'], 'Қосу': ['Включить', 'Turn on'],
  'Қонақ': ['Гость', 'Guest'], '{0} де осында': ['{0} тоже здесь', '{0} is here too'], '{0} әлі кірген жоқ': ['{0} ещё не был(а) здесь', '{0} has not visited yet'],
  '{0} соңғы рет {1} минут бұрын кірді': ['{0}: был(а) здесь {1} мин назад', '{0} was here {1} min ago'],
  '{0} соңғы рет {1} сағат бұрын кірді': ['{0}: был(а) здесь {1} ч назад', '{0} was here {1} h ago'],
  '{0} соңғы рет {1} күн бұрын кірді': ['{0}: был(а) здесь {1} дн. назад', '{0} was here {1} d ago'],
  'Өңдеу қосулы': ['Редактирование включено', 'Editing is on'], 'Өңдеу': ['Редактировать', 'Edit'], 'Басқару бөлмесі': ['Комната управления', 'Control room'], 'Шығу': ['Выйти', 'Leave'],
  'Бетке қойылатын бөлік': ['Часть фото для лица', 'Part of the photo to use'], 'Жақындату. Фотоны саусақпен жылжытуға болады.': ['Приближение. Фото можно двигать пальцем.', 'Zoom. Drag the photo to move it.'],
  'Болдырмау': ['Отмена', 'Cancel'], 'Жүктеліп жатыр': ['Загружается', 'Uploading'], 'Фотоны қою': ['Поставить фото', 'Use this photo'],
  'Пароль': ['Пароль', 'Password'], 'Ашылып жатыр': ['Открывается', 'Opening'], 'Кіру': ['Войти', 'Enter'],
  'Екі PIN бірдей емес.': ['PIN-коды не совпадают.', 'The two PINs differ.'], 'Кейіпкер таңдау': ['Выбор персонажа', 'Choose a character'], 
  '{0}, өзіңе PIN ойлап тап: 4–8 сан. Оны тек өзің біл.': ['{0}, придумай себе PIN: 4–8 цифр. Знать его должен только ты.', '{0}, make up a PIN of 4–8 digits. Keep it to yourself.'],
  '{0}, PIN-іңді енгіз.': ['{0}, введи свой PIN.', '{0}, enter your PIN.'], 'Жаңа PIN': ['Новый PIN', 'New PIN'], 'PIN-ді қайтала': ['Повтори PIN', 'Repeat the PIN'], 'Артқа': ['Назад', 'Back'],
  'Әлемге қосыла алмадық. Интернетті тексеріп, қайта көр.': ['Не удалось подключиться к миру. Проверь интернет и попробуй снова.', 'Could not reach the world. Check your internet and try again.'], 'Қайта көру': ['Попробовать снова', 'Try again'],
  'Қонақтар': ['Гости', 'Guests'], 'Кейіпкерлер': ['Персонажи', 'Characters'], 'Парольдер': ['Пароли', 'Passwords'], 'Бөлімдер': ['Разделы', 'Sections'],
  'Қазір осында': ['Сейчас здесь', 'Here now'], 'Бүгін': ['Сегодня', 'Today'], 'Барлығы': ['Всего', 'In total'], 'Сан қонақтың құрылғысы бойынша есептеледі.': ['Считаются устройства гостей.', 'Counted by guests’ devices.'],
  'Қонаққа ашық заттар': ['Открыто для гостей', 'Open to guests'],
  'Әзірге ештеңе ашылмаған, қонақ тек әлемнің өзін көреді.': ['Пока ничего не открыто, гость видит только сам мир.', 'Nothing is open yet. A guest sees only the world itself.'], 'Атаусыз': ['Без названия', 'Untitled'],
  'Сақталды': ['Сохранено', 'Saved'], 'Есімі': ['Имя', 'Name'],
  'Фотоны ауыстыру': ['Сменить фото', 'Change photo'], 'Фото қою': ['Добавить фото', 'Add a photo'], 'Фотоны алу': ['Убрать фото', 'Remove photo'],
  'Фото қою үшін алдымен файл қоймасын қосу керек.': ['Чтобы добавить фото, сначала подключи хранилище файлов.', 'Connect the file storage first to add a photo.'], 'Сақтау': ['Сохранить', 'Save'],
  'Кіру паролі': ['Пароль входа', 'Entry password'], 'Ауыстырсаң, басқа құрылғылардың бәрі шығарылады.': ['После смены все другие устройства выйдут.', 'Changing it signs out every other device.'],
  'Ауыстырсаң, басқа құрылғыларда өңдеу өшеді.': ['После смены редактирование выключится на других устройствах.', 'Changing it turns editing off on other devices.'],
  'Пароль ауыстырылды': ['Пароль изменён', 'Password changed'], 'Қай пароль?': ['Какой пароль?', 'Which password?'], 'Жаңа пароль': ['Новый пароль', 'New password'], 'Қазіргі өңдеу паролі': ['Текущий пароль редактирования', 'Current editing password'],
  'Ауыстыру': ['Сменить', 'Change'], 'PIN ауыстырылды': ['PIN изменён', 'PIN changed'], 'Менің PIN-ім': ['Мой PIN', 'My PIN'], 'Қазіргі PIN': ['Текущий PIN', 'Current PIN'], 'PIN-ді ауыстыру': ['Сменить PIN', 'Change PIN'],
  'Тіл': ['Язык', 'Language'], 'Музыка': ['Музыка', 'Music'], 'Музыканы қосу': ['Включить музыку', 'Turn music on'], 'Музыканы өшіру': ['Выключить музыку', 'Turn music off'],
  'Жүру: W A S D · Қарау: экранды басып, тінтуір · Секіру: Space · Жүгіру: Shift · Көзбен қарау: V': ['Идти: W A S D · Смотреть: клик и мышь · Прыжок: Space · Бег: Shift · От первого лица: V', 'Walk: W A S D · Look: click, then mouse · Jump: Space · Run: Shift · First person: V'],
  'Секіру': ['Прыжок', 'Jump'], 'Жүру': ['Идти', 'Walk'],
  'Бұл құрылғы 3D әлемді көрсете алмады. Браузерді жаңартып немесе басқасын ашып көр.': ['Это устройство не смогло показать 3D-мир. Обнови браузер или открой другой.', 'This device could not show the 3D world. Update the browser or try another.'],
  'Интернет жоқ сияқты. Байланысты тексеріп, қайта көр.': ['Похоже, нет интернета. Проверь связь и попробуй снова.', 'You seem to be offline. Check the connection and try again.'],
  'Сервер жауап бере алмады. Сәлден соң қайта көр.': ['Сервер не ответил. Попробуй чуть позже.', 'The server did not answer. Try again in a moment.'],
  'Сайттың паролі әлі орнатылмаған.': ['Пароль сайта ещё не задан.', 'The site password is not set yet.'], 'Пароль сәйкес келмейді.': ['Пароль не подходит.', 'That password does not match.'], 'PIN сәйкес келмейді.': ['PIN не подходит.', 'That PIN does not match.'],
  'PIN 4–8 саннан тұруы керек.': ['PIN должен быть из 4–8 цифр.', 'A PIN has 4–8 digits.'], 'Бұл кейіпкердің PIN-і бар екен. Соны енгіз.': ['У этого персонажа уже есть PIN. Введи его.', 'This character already has a PIN. Enter it.'],
  'Кіру уақыты бітті. Қайта кір.': ['Время входа истекло. Войди снова.', 'Your visit expired. Sign in again.'], 'Өңдеу режимі өшіп қалды. Қайта қосып көр.': ['Режим редактирования выключился. Включи его снова.', 'Editing turned off. Turn it on again.'],
  'Жаңа пароль кемінде 6 таңба болсын.': ['Новый пароль: не меньше 6 символов.', 'Use at least 6 characters.'], 'Бұл пароль басқа есікті ашады. Басқасын ойлап тап.': ['Этот пароль уже открывает другую дверь. Придумай другой.', 'That password opens another door. Pick a different one.'],
  'Есімді жаз.': ['Напиши имя.', 'Enter a name.'], 'Файл қоймасы әлі қосылмаған.': ['Хранилище файлов ещё не подключено.', 'The file storage is not connected yet.'],
  'Бұл файл түрі келмейді. Фото таңда.': ['Такой файл не подходит. Выбери фото.', 'That file type does not work. Choose a photo.'], 'Бұл браузер фотоны аша алмады. JPEG немесе PNG таңда.': ['Браузер не смог открыть фото. Выбери JPEG или PNG.', 'This browser could not open the photo. Choose a JPEG or PNG.'],
  'Қате енгізу көп болды. {0} минуттан кейін қайта көр.': ['Слишком много ошибок. Попробуй через {0} мин.', 'Too many wrong tries. Try again in {0} min.'],
};

let lang: Lang = 'kk';
try { const saved = localStorage.getItem('ou_lang'); if (saved && saved in LANGS) lang = saved as Lang; } catch { /* private window */ }
document.documentElement.lang = lang;

export const language = () => lang;
export function speak(next: Lang): void {
  lang = next; document.documentElement.lang = next;
  try { localStorage.setItem('ou_lang', next); } catch { /* only for this visit */ }
}
export function T(text: string, ...fill: (string | number)[]): string {
  const said = lang === 'kk' ? text : WORDS[text]?.[lang === 'ru' ? 0 : 1] ?? text;
  return fill.length ? said.replace(/\{(\d)\}/g, (_, i) => String(fill[Number(i)])) : said;
}
