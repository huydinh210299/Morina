const TIME_ZONE = "Asia/Ho_Chi_Minh";
const DAY_MS = 24 * 60 * 60 * 1000;
const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric"
});
const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

const getRentalBoardDates = (now) => {
  const parts = dateFormatter.formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type).value;
  const today = new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00+07:00`);
  return {
    today,
    tomorrow: new Date(today.getTime() + DAY_MS),
    dayAfterTomorrow: new Date(today.getTime() + 2 * DAY_MS)
  };
};

module.exports = {
  getRentalBoardDates,
  formatBoardDate: (value) => dateFormatter.format(value),
  formatBoardDateTime: (value) => value ? dateTimeFormatter.format(new Date(value)) : "—"
};
