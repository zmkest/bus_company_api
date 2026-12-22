import { envs } from '../../config/envs.js';

const timeFormat = new Intl.DateTimeFormat('es-EC', {
  timeZone: envs.app_timezone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export const formatTime = (date: Date) => timeFormat.format(date);
