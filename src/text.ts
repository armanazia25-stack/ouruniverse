import { ApiError } from './api';
import { T } from './i18n';

const ERRORS: Record<string, string> = {
  offline: 'Интернет жоқ сияқты. Байланысты тексеріп, қайта көр.',
  server_error: 'Сервер жауап бере алмады. Сәлден соң қайта көр.',
  not_set_up: 'Сайттың паролі әлі орнатылмаған.',
  wrong_password: 'Пароль сәйкес келмейді.',
  wrong_pin: 'PIN сәйкес келмейді.',
  pin_format: 'PIN 4–8 саннан тұруы керек.',
  pin_exists: 'Бұл кейіпкердің PIN-і бар екен. Соны енгіз.',
  signed_out: 'Кіру уақыты бітті. Қайта кір.',
  edit_mode_off: 'Өңдеу режимі өшіп қалды. Қайта қосып көр.',
  password_too_short: 'Жаңа пароль кемінде 6 таңба болсын.',
  password_in_use: 'Бұл пароль басқа есікті ашады. Басқасын ойлап тап.',
  guests_closed: 'Қонақ режимі қазір өшірулі. Оны басқару бөлмесінен қосуға болады.',
  conflict: 'Мұны басқа құрылғыда өзгертіп қойыпты. Жауып, қайта ашып көр.',
  in_trash: 'Мұны біреу алып тастапты. Жауып, қайта ашып көр.',
  name_missing: 'Есімді жаз.',
  storage_not_connected: 'Файл қоймасы әлі қосылмаған.',
  wrong_file_type: 'Бұл файл түрі келмейді. Фото не видео таңда.',
  photo_unreadable: 'Бұл браузер фотоны аша алмады. JPEG немесе PNG таңда.',
};

export function explain(e: unknown): string {
  if (!(e instanceof ApiError)) return T(ERRORS.server_error!);
  if (e.code === 'too_many_tries') {
    const min = Math.ceil((e.info.wait ?? 60) / 60);
    return T('Қате енгізу көп болды. {0} минуттан кейін қайта көр.', min);
  }
  return T(ERRORS[e.code] ?? ERRORS.server_error!);
}
