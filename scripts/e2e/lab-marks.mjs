// 互动页面里的标记和刻度：拨到几个位置，量它们的中心差多少

/** 在页面里跑，没有这类图就什么也不查。返回对不齐的地方 */
export function offMarks() {
  const found = [];
  const all = (selector) => [...document.querySelectorAll(selector)].filter((one) => one.getClientRects().length);
  const mid = (one) => {
    const { left, right, top, bottom } = one.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  };
  const same = (what, one, other) => Math.abs(one - other) > 1.5 && found.push(`${what}差 ${Math.round(Math.abs(one - other) * 10) / 10}`);
  const slide = (selector, value) => {
    const input = document.querySelector(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const still = document.head.appendChild(document.createElement('style'));
  still.textContent = '*{transition:none!important}';

  // 数轴：圆点、刻度、数字
  for (const marker of all('#axisMarker')) {
    const before = document.querySelector('#valueRange').value;
    for (const value of [-10, -3, 0, 7, 10]) {
      slide('#valueRange', value);
      const tick = all('.axis-tick')[value + 10];
      same(`圆点和 ${value} 的刻度`, mid(marker).x, mid(tick).x);
      if (tick.firstChild.getClientRects().length) same(`${value} 和它的刻度`, mid(tick.firstChild).x, mid(tick).x);
    }
    slide('#valueRange', before);
  }
  // 尺子：物体的两头
  for (const object of all('#measuredObject')) {
    const numbers = all('.ruler-numbers span');
    const from = Number(document.querySelector('#startRange').value);
    const long = Number(document.querySelector('#lengthRange').value);
    for (const start of [0, 9, 20 - long, from]) {
      slide('#startRange', start);
      const { left, right } = object.getBoundingClientRect();
      const at = Number(document.querySelector('#startRange').value);
      same(`物体左边和 ${at}`, left, mid(numbers[at]).x);
      same(`物体右边和 ${at + long}`, right, mid(numbers[at + long]).x);
    }
  }
  // 时间轴：涂到一半和涂满
  for (const fill of all('#timelineFill')) {
    const range = document.querySelector('#durationRange');
    const before = range.value;
    for (const [part, mark] of [[0.5, '#middleMark'], [1, '#maxMark']]) {
      slide('#durationRange', range.max * part);
      same(`涂色和 ${mark}`, fill.getBoundingClientRect().right, mid(document.querySelector(mark)).x);
    }
    slide('#durationRange', before);
  }
  // 量角器：射线和每个刻度都绕同一个点
  for (const ray of all('.angle-ray')) {
    const base = document.querySelector('.angle-base').getBoundingClientRect();
    const angle = ({ x, y }) => (Math.atan2((base.top + base.bottom) / 2 - y, x - base.left) * 180) / Math.PI;
    for (const mark of all('.degree-mark')) same(`刻度 ${mark.dataset.degree}°`, angle(mid(mark)), Number(mark.dataset.degree));
    same('射线的角度', angle(mid(ray)), -parseFloat(document.querySelector('.protractor').style.getPropertyValue('--target-angle')));
  }
  // 折线：折点和圆点、和下面的卡片
  const corners = (line) => [...line.points].map((point) => point.matrixTransform(line.getScreenCTM()));
  for (const line of all('.line-svg polyline'))
    corners(line).forEach((point, i) => {
      const dot = mid(all('.line-point')[i]);
      same(`第 ${i + 1} 个折点左右`, point.x, dot.x);
      same(`第 ${i + 1} 个折点上下`, point.y, dot.y);
    });
  for (const line of all('.double-chart-svg polyline')) corners(line).forEach((point, i) => same(`第 ${i + 1} 天的折点和卡片`, point.x, mid(all('.double-point')[i]).x));
  // 圆：半径的一头在按钮上
  for (const button of all('.radius-choice')) {
    button.click();
    const center = mid(document.querySelector('.circle-model'));
    const half = mid(document.querySelector('.circle-radius'));
    same(`${button.textContent} 左右`, 2 * half.x - center.x, mid(button).x);
    same(`${button.textContent} 上下`, 2 * half.y - center.y, mid(button).y);
  }
  // 钟面：数字都在圈里
  for (const number of all('div.clock-face .clock-number')) {
    const face = number.parentElement;
    const [center, at] = [mid(face), mid(number)];
    if (Math.hypot(at.x - center.x, at.y - center.y) + 10 > face.clientWidth / 2) found.push(`数字 ${number.textContent} 压在钟面边上`);
  }
  still.remove();
  return found.slice(0, 4);
}
