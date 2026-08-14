const form = document.querySelector('#profile-form');
const domain = document.querySelector('#domain');
const criteria = document.querySelector('#criteria');
const submitButton = document.querySelector('#submit-button');
const loading = document.querySelector('#loading');
const result = document.querySelector('#result');
const errorPanel = document.querySelector('#error');
const errorMessage = document.querySelector('#error-message');
const criteriaToggle = document.querySelector('#criteria-toggle');
const criteriaArea = document.querySelector('#criteria-area');
let currentProfile = null;
let currentLeads = [];
let currentMarket = null;
let currentMarketLeads = [];

criteriaToggle.addEventListener('click', () => { criteriaArea.hidden = !criteriaArea.hidden; criteriaToggle.textContent = criteriaArea.hidden ? 'Add ideal-customer criteria' : 'Hide ideal-customer criteria'; });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  result.hidden = true; errorPanel.hidden = true; loading.hidden = false; submitButton.disabled = true; submitButton.textContent = 'Profiling…';
  try {
    const response = await fetch('/api/v1/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain: domain.value, clientCriteria: criteria.value.trim() || undefined }) });
    const body = await response.json();
    if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The profile request failed.');
    renderProfile(body);
    result.hidden = false;
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) { errorMessage.textContent = error instanceof Error ? error.message : 'The profile request failed.'; errorPanel.hidden = false; }
  finally { loading.hidden = true; submitButton.disabled = false; submitButton.innerHTML = 'Profile company <span aria-hidden="true">→</span>'; }
});

function renderList(selector, values) { const list = document.querySelector(selector); list.replaceChildren(...values.map((value) => { const item = document.createElement('li'); item.textContent = value; return item; })); }
function renderProfile(profile) {
  currentProfile = profile;
  document.querySelector('#lead-results').hidden = true;
  const { firmographics, intelligence, synthesis } = profile;
  document.querySelector('#company-name').textContent = firmographics.name;
  document.querySelector('#company-meta').textContent = [firmographics.domain, firmographics.industry, firmographics.headcount ? `${firmographics.headcount.toLocaleString()} employees` : null].filter(Boolean).join(' · ');
  document.querySelector('#score strong').textContent = synthesis.icp_match_score;
  document.querySelector('#overview').textContent = synthesis.company_overview;
  document.querySelector('#hook').textContent = synthesis.personalized_sales_hook;
  document.querySelector('#rationale').textContent = synthesis.icp_score_rationale;
  renderList('#pain-points', synthesis.detected_pain_points); renderList('#recent-signals', synthesis.recent_signals);
  const fields = [['Industry', firmographics.industry || 'Not available'], ['Headcount', firmographics.headcount?.toLocaleString() || 'Not available'], ['Est. revenue', firmographics.estimatedRevenue || 'Not available'], ['Key executives', firmographics.keyExecutives.join(', ') || 'Not available']];
  const snapshot = document.querySelector('#firmographics'); snapshot.replaceChildren(...fields.flatMap(([label, value]) => { const term = document.createElement('dt'); term.textContent = label; const detail = document.createElement('dd'); detail.textContent = value; return [term, detail]; }));
  const sources = document.querySelector('#sources'); sources.replaceChildren(...intelligence.sources.slice(0, 6).map((url) => { const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = new URL(url).hostname; return link; }));
  if (!intelligence.sources.length) sources.textContent = 'No source URLs returned.';
  document.querySelector('#copy-hook').onclick = async () => { await navigator.clipboard.writeText(synthesis.personalized_sales_hook); document.querySelector('#copy-hook').textContent = 'Copied'; setTimeout(() => { document.querySelector('#copy-hook').textContent = 'Copy hook'; }, 1500); };
}

function safeCsvValue(value) { const text = String(value ?? ''); const neutralized = /^[=+\-@]/.test(text) ? `'${text}` : text; return `"${neutralized.replaceAll('"', '""')}"`; }
function renderLeads(leads) {
  const body = document.querySelector('#lead-table-body');
  body.replaceChildren(...leads.map((lead) => { const row = document.createElement('tr'); const name = document.createElement('td'); const strong = document.createElement('strong'); strong.textContent = lead.fullName; const company = document.createElement('span'); company.textContent = lead.companyName; name.append(strong, document.createElement('br'), company); const title = document.createElement('td'); title.textContent = lead.title || 'Not available'; const seniority = document.createElement('td'); seniority.textContent = lead.seniority || 'Not available'; const linkedin = document.createElement('td'); if (lead.linkedinUrl) { const link = document.createElement('a'); link.href = lead.linkedinUrl; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = 'View profile'; linkedin.append(link); } else { linkedin.textContent = 'Not available'; } const sources = document.createElement('td'); sources.className = 'source-cell'; sources.textContent = lead.dataSources.join(' · '); row.append(name, title, seniority, linkedin, sources); return row; }));
  document.querySelector('#lead-count').textContent = `${leads.length} qualified lead${leads.length === 1 ? '' : 's'} found`;
  document.querySelector('#lead-results').hidden = false;
}
document.querySelector('#find-leads').addEventListener('click', async () => {
  if (!currentProfile) return;
  const button = document.querySelector('#find-leads'); button.disabled = true; button.textContent = 'Searching…'; errorPanel.hidden = true;
  try {
    const response = await fetch('/api/v1/leads/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain: currentProfile.domain }) });
    const body = await response.json(); if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Lead search failed.');
    currentLeads = body.leads; renderLeads(currentLeads); document.querySelector('#lead-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) { errorMessage.textContent = error instanceof Error ? error.message : 'Lead search failed.'; errorPanel.hidden = false; }
  finally { button.disabled = false; button.textContent = 'Find key executives'; }
});
document.querySelector('#download-leads').addEventListener('click', () => {
  if (!currentLeads.length) return;
  const columns = ['Full Name', 'Job Title', 'Seniority', 'Company', 'Company Domain', 'LinkedIn URL', 'Company Website', 'Sources'];
  const rows = currentLeads.map((lead) => [lead.fullName, lead.title, lead.seniority, lead.companyName, lead.companyDomain, lead.linkedinUrl, lead.companyWebsite, lead.dataSources.join('; ')]);
  const csv = `\uFEFF${[columns, ...rows].map((row) => row.map(safeCsvValue).join(',')).join('\r\n')}`;
  const download = document.createElement('a'); download.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); download.download = `qualified-leads-${currentProfile.domain}.csv`; download.click(); URL.revokeObjectURL(download.href);
});

const marketForm = document.querySelector('#market-form');
const countrySelect = document.querySelector('#country');
const sectorSelect = document.querySelector('#sector');
const marketCriteria = document.querySelector('#market-criteria');
const hsCodesInput = document.querySelector('#hs-codes');
const marketSubmit = document.querySelector('#market-submit-button');
const marketResult = document.querySelector('#market-result');
const marketCompanyLimit = document.querySelector('#market-company-limit');
const enrichEmails = document.querySelector('#enrich-emails');

function addGroupedOptions(select, groups) {
  Object.entries(groups).forEach(([groupName, values]) => {
    const group = document.createElement('optgroup'); group.label = groupName;
    values.split('|').forEach((value) => { const option = document.createElement('option'); option.value = value; option.textContent = value; group.append(option); });
    select.append(group);
  });
}
addGroupedOptions(countrySelect, window.MARKET_DATA.countries);
addGroupedOptions(sectorSelect, window.MARKET_DATA.sectors);

document.querySelectorAll('.mode-button').forEach((button) => button.addEventListener('click', () => {
  const mode = button.dataset.mode;
  document.querySelectorAll('.mode-button').forEach((item) => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-selected', String(active)); });
  document.querySelector('[data-panel="company"]').hidden = mode !== 'company';
  document.querySelector('[data-panel="market"]').hidden = mode !== 'market';
  result.hidden = true; marketResult.hidden = true; errorPanel.hidden = true;
}));

marketForm.addEventListener('submit', async (event) => {
  event.preventDefault(); result.hidden = true; marketResult.hidden = true; errorPanel.hidden = true; loading.hidden = false; marketSubmit.disabled = true; marketSubmit.textContent = 'Analyzing…';
  try {
    const hsCodes = hsCodesInput.value.split(',').map((code) => code.trim()).filter(Boolean);
    if (hsCodes.some((code) => !/^\d{2}(?:\d{2})?(?:\d{2})?$/.test(code))) throw new Error('Each HS code must contain 2, 4, or 6 digits. Separate multiple codes with commas.');
    const response = await fetch('/api/v1/market-analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ country: countrySelect.value, sector: sectorSelect.value, hsCodes, clientCriteria: marketCriteria.value.trim() || undefined }) });
    const body = await response.json();
    if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The market analysis failed.');
    renderMarket(body); marketResult.hidden = false; marketResult.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) { errorMessage.textContent = error instanceof Error ? error.message : 'The market analysis failed.'; errorPanel.hidden = false; }
  finally { loading.hidden = true; marketSubmit.disabled = false; marketSubmit.innerHTML = 'Analyze this market <span aria-hidden="true">→</span>'; }
});

function renderSources(selector, values) { const container = document.querySelector(selector); container.replaceChildren(...values.slice(0, 6).map((url) => { const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = new URL(url).hostname; return link; })); if (!values.length) container.textContent = 'No source URLs returned.'; }
function renderMarket(analysis) {
  currentMarket = analysis;
  document.querySelector('#market-lead-results').hidden = true;
  const { country, sector, hsCodes, intelligence, synthesis } = analysis;
  document.querySelector('#market-title').textContent = sector; document.querySelector('#market-subtitle').textContent = country;
  document.querySelector('#opportunity-score strong').textContent = synthesis.opportunity_score; document.querySelector('#market-overview').textContent = synthesis.market_overview;
  document.querySelector('#outreach-angle').textContent = synthesis.recommended_outreach_angle; document.querySelector('#opportunity-rationale').textContent = synthesis.opportunity_rationale;
  renderList('#market-drivers', synthesis.market_drivers); renderList('#buyer-pain-points', synthesis.buyer_pain_points); renderList('#market-signals', synthesis.recent_signals);
  const scope = document.querySelector('#market-scope'); const entries = [['Location', country], ['Sector', sector], ['HS codes', hsCodes.length ? hsCodes.join(', ') : 'Not specified'], ['Research window', 'Last 90 days']]; scope.replaceChildren(...entries.flatMap(([label, value]) => { const term = document.createElement('dt'); term.textContent = label; const detail = document.createElement('dd'); detail.textContent = value; return [term, detail]; }));
  renderSources('#market-sources', intelligence.sources);
  document.querySelector('#copy-angle').onclick = async () => { await navigator.clipboard.writeText(synthesis.recommended_outreach_angle); document.querySelector('#copy-angle').textContent = 'Copied'; setTimeout(() => { document.querySelector('#copy-angle').textContent = 'Copy angle'; }, 1500); };
}

function renderMarketLeads(companies) {
  const leads = companies.flatMap((company) => company.leads.map((lead) => ({ ...lead, marketCompany: company })));
  const body = document.querySelector('#market-lead-table-body');
  body.replaceChildren(...leads.map((lead) => { const row = document.createElement('tr'); const company = document.createElement('td'); const companyName = document.createElement('strong'); companyName.textContent = lead.marketCompany.companyName; const companyDomain = document.createElement('span'); companyDomain.textContent = lead.marketCompany.companyDomain; company.append(companyName, document.createElement('br'), companyDomain); const executive = document.createElement('td'); executive.textContent = lead.fullName; const role = document.createElement('td'); role.textContent = lead.title || 'Not available'; const email = document.createElement('td'); email.textContent = lead.workEmail || 'Not available'; const linkedin = document.createElement('td'); if (lead.linkedinUrl) { const link = document.createElement('a'); link.href = lead.linkedinUrl; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = 'View profile'; linkedin.append(link); } else { linkedin.textContent = 'Not available'; } const sources = document.createElement('td'); sources.className = 'source-cell'; sources.textContent = lead.dataSources.join(' · '); row.append(company, executive, role, email, linkedin, sources); return row; }));
  document.querySelector('#market-lead-count').textContent = `${leads.length} qualified lead${leads.length === 1 ? '' : 's'} found`;
  document.querySelector('#market-company-count').textContent = `${companies.length} matching companies discovered`;
  document.querySelector('#market-lead-results').hidden = false;
  return leads;
}
document.querySelector('#find-market-leads').addEventListener('click', async () => {
  if (!currentMarket) return;
  const button = document.querySelector('#find-market-leads'); button.disabled = true; button.textContent = 'Generating…'; errorPanel.hidden = true;
  try {
    const response = await fetch('/api/v1/leads/market-search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ country: currentMarket.country, sector: currentMarket.sector, hsCodes: currentMarket.hsCodes, companyLimit: Number(marketCompanyLimit.value), enrichEmails: enrichEmails.checked }) });
    const body = await response.json(); if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Bulk lead generation failed.');
    currentMarketLeads = renderMarketLeads(body.companies); document.querySelector('#market-lead-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) { errorMessage.textContent = error instanceof Error ? error.message : 'Bulk lead generation failed.'; errorPanel.hidden = false; }
  finally { button.disabled = false; button.textContent = 'Generate qualified leads'; }
});
document.querySelector('#download-market-leads').addEventListener('click', () => {
  if (!currentMarketLeads.length) return;
  const columns = ['Company', 'Company Domain', 'Industry', 'Headcount', 'Executive Name', 'Job Title', 'Seniority', 'Work Email', 'LinkedIn URL', 'Company Website', 'Sources'];
  const rows = currentMarketLeads.map((lead) => [lead.marketCompany.companyName, lead.marketCompany.companyDomain, lead.marketCompany.industry, lead.marketCompany.headcount, lead.fullName, lead.title, lead.seniority, lead.workEmail, lead.linkedinUrl, lead.companyWebsite, lead.dataSources.join('; ')]);
  const csv = `\uFEFF${[columns, ...rows].map((row) => row.map(safeCsvValue).join(',')).join('\r\n')}`;
  const download = document.createElement('a'); download.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); download.download = `market-leads-${currentMarket.country}-${currentMarket.sector}.csv`.replaceAll(' ', '-').toLowerCase(); download.click(); URL.revokeObjectURL(download.href);
});
