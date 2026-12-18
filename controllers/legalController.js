const renderPrivacyPolicy = (req, res) => {
  res.render("pages/legal/privacy-policy", {
    title: "Chính sách quyền riêng tư"
  });
};

const renderTerms = (req, res) => {
  res.render("pages/legal/terms", {
    title: "Điều khoản sử dụng"
  });
};

module.exports = {
  renderPrivacyPolicy,
  renderTerms
};
