// Run after regenerating the figures in sabkhaguard/dashboard_plots.py.
// The Arabic figures use the same model report, season windows and holdout.
import { readFileSync, writeFileSync } from "node:fs";
const assets = new URL("../dashboard/assets/", import.meta.url);
const file = process.argv[2] || new URL("../outputs/2026-ten-year/multiyear_comparison.json", import.meta.url);
const data = JSON.parse(readFileSync(file, "utf8"));
const regimes = Object.entries(data.training_windows).map(([key, seasons]) => {
  const years = seasons.map(s => s.start.slice(0, 4));
  return { label: years.length === 1 ? years[0] : years[0] + "–" + years.at(-1), ...data[key].unet };
});
const colors = ["#a0d5bc", "#22664e"];
const lossColors = ["#687e73", "#b26728", colors[1]];
const label = (x, y, text, size=17, fill="#213f33") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" direction="${/[ء-ي]/.test(text) ? "rtl" : "ltr"}">${text}</text>`;
function save(name, title, content) {
  writeFileSync(new URL("model/" + name + "-ar.svg", assets),
    `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="ar" viewBox="0 0 640 340" font-family="Tahoma,Arial,sans-serif" text-anchor="middle">
<title>${title}</title>
<rect width="640" height="340" fill="white"/>
${label(320,28,title,20)}
${content.join("\n")}
</svg>\n`);
}
const legend = (names, palette) => names.map((name,i) => {
  const x = 320 + (i-(names.length-1)/2)*176;
  return `<rect x="${x+61}" y="46" width="16" height="14" fill="${palette[i]}"/>` + label(x,60,name);
});
const partitions = () => legend(["التدريب", "الاختبار"], colors);
function axis(content, ticks) {
  ticks.forEach(([value,y]) => {
    content.push(`<path d="M58 ${y}H624" stroke="#e2ebe4"/>`, label(29,y+5,value,15));
  });
}
const loss = legend(regimes.map(r=>r.label), lossColors);
const maxLoss = Math.ceil(Math.max(...regimes.flatMap(r=>r.training.mean_batch_loss_by_epoch))*10)/10;
axis(loss, Array.from({length:6}, (_,i)=>[(maxLoss*i/5).toFixed(2), 280-40*i]));
regimes.forEach(({training}, i) => {
  const values = training.mean_batch_loss_by_epoch;
  const points = values.map((value,j) => [66+546*j/(values.length-1), Math.round(280-200*value/maxLoss)]);
  loss.push(`<polyline points="${points.join(" ")}" fill="none" stroke="${lossColors[i]}" stroke-width="3"/>`);
  points.forEach(([x,y],j) => {
    loss.push(`<circle cx="${x}" cy="${y}" r="4" fill="${lossColors[i]}"/>`);
    if (!i) loss.push(label(x,304,j+1));
  });
});
loss.push(label(336,330,"دورة التدريب"));
save("unet-loss", "متوسط الخسارة في دفعات التدريب", loss);

function bar(x, height, group, width=70) {
  const h = Math.round(height);
  return `<rect x="${x-width/2}" y="${280-h}" width="${width}" height="${h}" fill="${colors[group]}"/>`;
}
const accuracy = partitions();
axis(accuracy, [0,25,50,75,100].map(n => [n+"%",280-n*1.8]));
regimes.forEach((r,i) => {
  const mid = 154+i*188;
  accuracy.push(label(mid,312,r.label));
  [r.train_metrics,r.metrics].forEach(({accuracy: value}, j) => {
    const x = mid-39+j*78;
    accuracy.push(bar(x,180*value,j),label(x,272-value*180,(value*100).toFixed(1)+"%"));
  });
});
save("unet-accuracy", "نسبة التطابق مع خريطة هيئة البيئة", accuracy);

const support = partitions();
const scale = n => Math.log10(n) * 45;
axis(support,[1,10,100,1000].map(n=>[n,280-scale(n)]));
["low","high"].forEach((key,i) => {
  const mid = 204+270*i;
  support.push(label(mid,312, i ? "ملوحة مرتفعة" : "ملوحة منخفضة"));
  ["train","holdout"].forEach((group,j) => {
    const x = mid-59+j*118;
    const count = data.pixel_counts[group][key];
    const polygons = data.polygon_counts_by_class[group][key];
    support.push(bar(x,scale(count),j,106),label(x,250-scale(count),count+" بكسل"),label(x,271-scale(count),"المضلعات "+polygons,15));
  });
});
save("label-support", "عدد المواقع المصنّفة بمقياس لوغاريتمي", support);

const matrix = [label(395,61,"توقّع النموذج"),label(81,107,"الخريطة")];
const names = ["منخفضة","مرتفعة"];
data.pooled_seasons.unet.metrics.confusion_matrix.forEach((row,i) => {
  matrix.push(label(81,172+102*i,names[i]),label(263+257*i,107,names[i]));
  row.forEach((n,j) => {
    const x=138+j*257, y=119+i*102;
    matrix.push(`<rect x="${x}" y="${y}" width="249" height="96" rx="6" fill="${i===j ? colors[1] : "#e2ebe4"}"/>`, label(x+125,y+60,n,36,i===j ? "white" : "#213f33"));
  });
});
save("unet-confusion","ملوحة التربة في مربعات الاختبار", matrix);
