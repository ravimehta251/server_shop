// Mock SMS sender - integrate real provider in production
const sendSMS = async (to, message) => {
  console.log(`Mock SMS to ${to}: ${message}`);
  return { success: true, to, message };
};

module.exports = { sendSMS };