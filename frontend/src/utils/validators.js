/**
 * 身份证号格式校验
 * @param {string} idCard 身份证号
 * @returns {object} { valid: boolean, message: string }
 */
export const validateIdCard = (idCard) => {
  if (!idCard || idCard.trim() === '') {
    return { valid: false, message: '请输入身份证号' };
  }

  // 长度校验
  if (idCard.length !== 18) {
    return { valid: false, message: '身份证号长度必须为18位' };
  }

  // 格式校验：前17位必须为数字，最后一位可以是数字或X
  const pattern = /^\d{17}[\dXx]$/;
  if (!pattern.test(idCard)) {
    return { valid: false, message: '身份证号格式不正确，请检查并重新输入' };
  }

  // 地区码校验（前6位）
  const areaCode = idCard.substring(0, 6);
  // 简单的地区码校验：前6位应为有效的地区代码
  // 这里不做严格的地区码校验，因为地区码列表较长且会更新

  // 出生日期校验（第7-14位）
  const birthDateStr = idCard.substring(6, 14);
  const year = parseInt(birthDateStr.substring(0, 4));
  const month = parseInt(birthDateStr.substring(4, 6));
  const day = parseInt(birthDateStr.substring(6, 8));

  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();

  // 年份校验
  if (year < 1900 || year > currentYear) {
    return { valid: false, message: '身份证号中的出生年份不正确' };
  }

  // 月份校验
  if (month < 1 || month > 12) {
    return { valid: false, message: '身份证号中的出生月份不正确' };
  }

  // 日期校验
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > daysInMonth) {
    return { valid: false, message: '身份证号中的出生日期不正确' };
  }

  // 校验码校验（第18位）
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const checkCodes = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += parseInt(idCard.charAt(i)) * weights[i];
  }
  const checkCode = checkCodes[sum % 11];
  if (idCard.charAt(17).toUpperCase() !== checkCode) {
    return { valid: false, message: '身份证号校验码不正确' };
  }

  return { valid: true, message: '' };
};

/**
 * 检查同一单位内是否存在重复的身份证号
 * @param {Array} contacts 联系人数组
 * @returns {object} { hasDuplicate: boolean, message: string }
 */
export const checkDuplicateIdCard = (contacts) => {
  if (!contacts || contacts.length < 2) {
    return { hasDuplicate: false, message: '' };
  }

  const idCards = contacts
    .filter(c => c.idCard && c.idCard.trim() !== '')
    .map(c => c.idCard.trim());

  const uniqueCards = new Set(idCards);

  if (idCards.length !== uniqueCards.size) {
    return {
      hasDuplicate: true,
      message: '同一单位下存在重复的身份证号，请修改'
    };
  }

  return { hasDuplicate: false, message: '' };
};
