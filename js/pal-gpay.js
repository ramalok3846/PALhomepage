/* Google Pay 결제창 도우미 (카드 정보는 Google 결제창이 받고, PAL 서버에는 "결제 토큰"만 전달돼요)
 *   PalGPay.pay({ test:true|false, cfg, price, label }) → Promise<token 문자열>
 *   - test:true  → Google Pay TEST 환경 + 예시 게이트웨이 (돈이 청구되지 않아요)
 *   - test:false → PRODUCTION 환경, cfg(paymentConfig: gateway · gatewayMerchantId · merchantId · merchantName) 필요
 *   PalGPay.ready(test) → Promise<boolean>   이 기기·브라우저에서 Google Pay를 쓸 수 있는지
 */
(function (g) {
  'use strict';
  var SRC = 'https://pay.google.com/gp/p/js/pay.js';
  var loading = null;
  function load() {
    if (g.google && g.google.payments && g.google.payments.api) return Promise.resolve();
    if (!loading) loading = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = SRC; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { loading = null; rej(new Error('Google Pay를 불러오지 못했어요. 네트워크를 확인해 주세요.')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  var base = { apiVersion: 2, apiVersionMinor: 0 };
  var methods = [{
    type: 'CARD',
    parameters: { allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'], allowedCardNetworks: ['MASTERCARD', 'VISA', 'JCB'] }
  }];
  function client(test) { return new g.google.payments.api.PaymentsClient({ environment: test ? 'TEST' : 'PRODUCTION' }); }
  function ready(test) {
    return load().then(function () {
      return client(test).isReadyToPay(Object.assign({}, base, { allowedPaymentMethods: methods }));
    }).then(function (r) { return !!(r && r.result); }, function () { return false; });
  }
  function pay(o) {
    var test = o.test !== false, cfg = o.cfg || {};
    if (!test && !(cfg.gateway && cfg.gatewayMerchantId && cfg.merchantId)) return Promise.reject(new Error('실제 결제 설정(게이트웨이·판매자 ID)이 아직 없어요.'));
    return load().then(function () {
      var spec = { type: 'PAYMENT_GATEWAY', parameters: test ? { gateway: 'example', gatewayMerchantId: 'exampleGatewayMerchantId' } : { gateway: cfg.gateway, gatewayMerchantId: cfg.gatewayMerchantId } };
      var req = Object.assign({}, base, {
        allowedPaymentMethods: [Object.assign({}, methods[0], { tokenizationSpecification: spec })],
        transactionInfo: { totalPriceStatus: 'FINAL', totalPrice: String(Math.max(0, Math.floor(Number(o.price) || 0))), currencyCode: 'KRW', countryCode: 'KR' },
        merchantInfo: test ? { merchantName: (cfg.merchantName || 'PAL') } : { merchantId: cfg.merchantId, merchantName: cfg.merchantName || 'PAL' }
      });
      return client(test).loadPaymentData(req);
    }).then(function (d) {
      var t = d && d.paymentMethodData && d.paymentMethodData.tokenizationData && d.paymentMethodData.tokenizationData.token;
      if (!t) throw new Error('결제 정보를 받지 못했어요.');
      return t;
    }).catch(function (e) {
      if (e && e.statusCode === 'CANCELED') { var c = new Error('결제를 취소했어요.'); c.canceled = true; throw c; }
      throw e;
    });
  }
  g.PalGPay = { ready: ready, pay: pay };
})(window);
