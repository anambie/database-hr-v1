/**
 * HRCore Drive — Main Frontend Controller
 * Menangani Landing Page, Login RBAC, Dashboard, Database Karyawan (5 Modul),
 * Form Tambah/Edit Karyawan, Form Terpisah Modul 4 & 5 + Upload File Google Drive,
 * Document Explorer, Manajemen User (Admin Only), dan Pengaturan Google Drive.
 */
(function () {
  const OPT = window.HRCORE_CONFIG.OPTIONS;

  const state = {
    session: null,
    route: 'dashboard',
    selectedEmployeeId: null,
    profileTab: 'personal',
    profileSubTab3: 'summary',
    profileSubTab4: 'attendance',
    profileSubTab5: 'performance',
    profileSubTab6: 'trips',
    masterTab: 'departments',
    taFilterBranch: '',
    taFilterGrade: '',
    bulkPayslipRows: [],
    bulkFileName: '',
    bulkFilterStatus: '',
    bulkFilterPlacement: '',
    bulkSearch: '',
    bulkOverwrite: true,
    bulkDistPeriod: '',
    recapSearch: '',
    recapFilterBranch: '',
    recapFilterActivity: '',
    searchQuery: '',
    filterDept: '',
    filterStatus: '',
    filterActiveStatus: '',
    filterBranch: '',
    filterPlacement: '',
    docSearch: '',
    docCategory: '',
    data: {
      meta: {},
      masterData: {
        departments: [],
        employmentStatuses: [],
        branches: [],
        positions: [],
        activeStatuses: [],
        grades: [],
        leaveTypes: [],
        overtimeActivityTypes: [],
        travelAllowances: []
      },
      employees: [],
      attendance: [],
      leaves: [],
      overtimes: [],
      performance: [],
      development: [],
      businessTrips: [],
      assignmentLetters: [],
      payslips: [],
      overtimeRecaps: [],
      files: [],
      users: []
    },
    fileUrlCache: {} // cache blob dataUrl untuk mode demo lokal
  };

  /* ==========================================================================
   * UTILITIES
   * ========================================================================*/
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(val) {
    return String(val === undefined || val === null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAdmin() {
    return Boolean(state.session && state.session.user && state.session.user.role === 'Admin');
  }

  function isHeadOfficeBranch(branch) {
    return String(branch || '').trim().toLowerCase() === 'kantor pusat - jakarta';
  }

  function getEmployeePlacement(emp) {
    const em = (emp && emp.employment) || {};
    if (em.placement === 'Site' || em.placement === 'Head Office') return em.placement;
    return isHeadOfficeBranch(em.branch) ? 'Head Office' : 'Site';
  }

  function canAccessCompensation(emp) {
    if (isAdmin()) return true;
    return getEmployeePlacement(emp) === 'Site';
  }

  function formatRupiah(num) {
    const n = Number(num) || 0;
    return 'Rp ' + n.toLocaleString('id-ID');
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateLongId(iso) {
    if (!iso) return '-';
    const parts = String(iso).split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      return `${parts[2]} ${months[parts[1] - 1] || ''} ${parts[0]}`;
    }
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatPeriodId(ym) {
    if (!ym) return '-';
    const parts = String(ym).split('-').map(Number);
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      return `${months[parts[1] - 1] || parts[1]} ${parts[0]}`;
    }
    return ym;
  }

  function normalizeNik(raw) {
    return String(raw === undefined || raw === null ? '' : raw).replace(/^'+/, '').replace(/[\s.-]+/g, '').trim();
  }

  function numberToTerbilang(num) {
    const n = Math.floor(Math.abs(Number(num) || 0));
    if (n === 0) return 'Nol Rupiah';
    const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    const convert = x => {
      if (x < 12) return satuan[x];
      if (x < 20) return convert(x - 10) + ' Belas';
      if (x < 100) return convert(Math.floor(x / 10)) + ' Puluh' + (x % 10 ? ' ' + convert(x % 10) : '');
      if (x < 200) return 'Seratus' + (x - 100 ? ' ' + convert(x - 100) : '');
      if (x < 1000) return convert(Math.floor(x / 100)) + ' Ratus' + (x % 100 ? ' ' + convert(x % 100) : '');
      if (x < 2000) return 'Seribu' + (x - 1000 ? ' ' + convert(x - 1000) : '');
      if (x < 1000000) return convert(Math.floor(x / 1000)) + ' Ribu' + (x % 1000 ? ' ' + convert(x % 1000) : '');
      if (x < 1000000000) return convert(Math.floor(x / 1000000)) + ' Juta' + (x % 1000000 ? ' ' + convert(x % 1000000) : '');
      return convert(Math.floor(x / 1000000000)) + ' Miliar' + (x % 1000000000 ? ' ' + convert(x % 1000000000) : '');
    };
    return convert(n).replace(/\s+/g, ' ').trim() + ' Rupiah';
  }

  function parseCsvText(rawText) {
    const text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!text) return [];
    const firstLine = text.split('\n')[0] || '';
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const delim = semiCount > commaCount ? ';' : ',';

    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { cur += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === delim) { row.push(cur.trim()); cur = ''; }
        else if (ch === '\n') { row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
        else { cur += ch; }
      }
    }
    row.push(cur.trim());
    if (row.some(cell => cell !== '')) rows.push(row);
    return rows;
  }

  function parseRupiahInput(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const cleaned = String(val || '').replace(/rp/gi, '').replace(/\s+/g, '').replace(/\./g, '').replace(/,/g, '.');
    const n = Number(cleaned);
    return isNaN(n) ? 0 : Math.max(0, Math.round(n));
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getInitials(name) {
    const parts = String(name || 'HR').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Menentukan Status Karyawan (Aktif / Non-Aktif) secara otomatis berdasarkan Tanggal Keluar / Resign:
   * - Jika resignDate terisi dan <= hari ini -> otomatis 'Non-Aktif'
   * - Jika resignDate terisi dan > hari ini -> masih 'Aktif' (akan otomatis Non-Aktif saat tanggal tiba)
   * - Jika resignDate kosong -> gunakan status yang dipilih (default 'Aktif')
   */
  function resolveActiveStatusFromResign(resignDate, manualStatus) {
    const rd = String(resignDate || '').trim();
    if (rd) {
      return rd <= getTodayIso() ? 'Non-Aktif' : 'Aktif';
    }
    return manualStatus || 'Aktif';
  }

  function getEffectiveActiveStatus(emp) {
    const em = (emp && emp.employment) || {};
    return resolveActiveStatusFromResign(em.resignDate, em.activeStatus);
  }

  function calcTenure(joinDate, resignDate) {
    if (!joinDate) return '-';
    const start = new Date(joinDate);
    if (isNaN(start.getTime())) return '-';
    const todayIso = getTodayIso();
    const useEnd = resignDate && resignDate <= todayIso ? new Date(resignDate) : new Date();
    let months = (useEnd.getFullYear() - start.getFullYear()) * 12 + (useEnd.getMonth() - start.getMonth());
    if (useEnd.getDate() < start.getDate()) months--;
    if (months < 0) return 'Belum mulai';
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    if (years === 0) return `${remMonths} bulan`;
    if (remMonths === 0) return `${years} tahun`;
    return `${years} thn ${remMonths} bln`;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const target = new Date(dateStr);
    if (isNaN(target.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  }

  function statusBadgeClass(status) {
    const s = String(status || '').toLowerCase();
    if (s.includes('non-aktif') || s.includes('nonaktif') || s.includes('alpa') || s.includes('ditolak') || s.includes('sp ') || s.includes('perlu perbaikan')) return 'badge-red';
    if (s.includes('tetap') || s.includes('hadir') || s.includes('disetujui') || s.includes('aktif') || s.includes('lunas') || s.includes('sangat baik')) return 'badge-green';
    if (s.includes('kontrak') || s.includes('pkwt') || s.includes('menunggu') || s.includes('terlambat') || s.includes('probation') || s.includes('berjalan')) return 'badge-amber';
    if (s.includes('magang') || s.includes('freelance') || s.includes('dinas') || s.includes('wfh')) return 'badge-purple';
    return 'badge-blue';
  }

  function renderSelectOptions(list, selected, placeholder) {
    let html = placeholder ? `<option value="">${esc(placeholder)}</option>` : '';
    list.forEach(item => {
      html += `<option value="${esc(item)}" ${item === selected ? 'selected' : ''}>${esc(item)}</option>`;
    });
    return html;
  }

  function getMasterList(key) {
    const md = (state.data && state.data.masterData) || {};
    const fallbackMap = {
      departments: OPT.DEPARTMENTS || [],
      employmentStatuses: OPT.EMPLOYMENT_STATUS || [],
      branches: OPT.BRANCHES || [],
      positions: OPT.POSITIONS || [],
      activeStatuses: OPT.ACTIVE_STATUS || ['Aktif', 'Non-Aktif'],
      grades: OPT.GRADES || [],
      leaveTypes: OPT.LEAVE_TYPES || ['Cuti Tahunan', 'Cuti Sakit', 'Cuti Melahirkan', 'Izin Khusus', 'Izin Tanpa Upah (Unpaid Leave)'],
      overtimeActivityTypes: OPT.OVERTIME_ACTIVITY_TYPES || ['Penggantian', 'Overtime', 'Kelebihan Jam Kerja']
    };
    return Array.isArray(md[key]) && md[key].length ? md[key] : fallbackMap[key];
  }

  function renderManagerOptions(selectedManager, excludeEmployeeId) {
    const emps = (state.data.employees || [])
      .filter(e => e.id !== excludeEmployeeId && e.personal && e.personal.fullName)
      .sort((a, b) => a.personal.fullName.localeCompare(b.personal.fullName, 'id'));

    const existingNames = new Set(emps.map(e => e.personal.fullName));
    let html = '<option value="">-- Pilih Atasan Langsung --</option>';

    if (selectedManager && !existingNames.has(selectedManager)) {
      html += `<option value="${esc(selectedManager)}" selected>${esc(selectedManager)}</option>`;
    }

    emps.forEach(e => {
      const name = e.personal.fullName;
      const pos = e.employment && e.employment.position ? ` — ${e.employment.position}` : '';
      const statusTag = getEffectiveActiveStatus(e) === 'Non-Aktif' ? ' (Non-Aktif)' : '';
      html += `<option value="${esc(name)}" ${name === selectedManager ? 'selected' : ''}>${esc(name)}${esc(pos)}${statusTag}</option>`;
    });

    return html;
  }

  function renderRoleOrDivisionOptions(selectedValue, placeholder) {
    const positions = getMasterList('positions');
    const departments = getMasterList('departments');
    const known = new Set([...positions, ...departments]);

    let html = `<option value="">${esc(placeholder || '-- Pilih Jabatan / Divisi --')}</option>`;
    if (selectedValue && !known.has(selectedValue)) {
      html += `<optgroup label="Nilai Tercatat"><option value="${esc(selectedValue)}" selected>${esc(selectedValue)}</option></optgroup>`;
    }
    html += `<optgroup label="Jabatan / Posisi (Master Data)">` +
      positions.map(p => `<option value="${esc(p)}" ${p === selectedValue ? 'selected' : ''}>${esc(p)}</option>`).join('') +
      `</optgroup>`;
    html += `<optgroup label="Departemen / Divisi (Master Data)">` +
      departments.map(d => `<option value="${esc(d)}" ${d === selectedValue ? 'selected' : ''}>${esc(d)}</option>`).join('') +
      `</optgroup>`;
    return html;
  }

  function getTravelAllowances() {
    const md = (state.data && state.data.masterData) || {};
    return Array.isArray(md.travelAllowances) ? md.travelAllowances : [];
  }

  function findTravelAllowanceRule(branch, grade) {
    if (!branch || !grade) return null;
    return getTravelAllowances().find(
      r => String(r.branch) === String(branch) && String(r.grade) === String(grade)
    ) || null;
  }

  function renderSelectOptionsWithCurrent(list, selected, placeholder) {
    const items = [...list];
    if (selected && !items.includes(selected)) {
      items.unshift(selected);
    }
    return renderSelectOptions(items, selected, placeholder);
  }

  function toast(message, type = 'info') {
    const container = $('#toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function setLoading(show, text = 'Memproses data...') {
    $('#loading-text').textContent = text;
    $('#loading-overlay').classList.toggle('hidden', !show);
  }

  /* ==========================================================================
   * MODAL SYSTEM
   * ========================================================================*/
  function openModal({ title, subtitle = '', bodyHtml, footerHtml = '', size = '' }) {
    const dialog = $('#modal-dialog');
    dialog.className = 'modal-dialog' + (size ? ' ' + size : '');
    $('#modal-title').textContent = title;
    $('#modal-subtitle').textContent = subtitle;
    $('#modal-subtitle').classList.toggle('hidden', !subtitle);
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-footer').innerHTML = footerHtml;
    $('#modal-footer').classList.toggle('hidden', !footerHtml);
    $('#modal-root').classList.remove('hidden');
  }

  function closeModal() {
    $('#modal-root').classList.add('hidden');
    $('#modal-body').innerHTML = '';
    $('#modal-footer').innerHTML = '';
  }

  /* ==========================================================================
   * FILE PREVIEW & GOOGLE DRIVE LINK HELPERS
   * ========================================================================*/
  async function resolveFileUrl(fileObj) {
    if (!fileObj) return null;
    if (fileObj.previewUrl) return fileObj.previewUrl;
    if (fileObj.webViewLink) return fileObj.webViewLink;
    if (fileObj.id) {
      if (state.fileUrlCache[fileObj.id]) return state.fileUrlCache[fileObj.id];
      const dataUrl = await window.HRStorage.getLocalFileBlob(fileObj.id);
      if (dataUrl) {
        state.fileUrlCache[fileObj.id] = dataUrl;
        return dataUrl;
      }
    }
    return null;
  }

  async function hydrateLazyImages() {
    const imgs = $$('img[data-file-id]');
    for (const img of imgs) {
      const fid = img.getAttribute('data-file-id');
      const fallbackUrl = img.getAttribute('data-preview-url');
      if (fallbackUrl) {
        img.src = fallbackUrl;
        continue;
      }
      if (!fid) continue;
      if (state.fileUrlCache[fid]) {
        img.src = state.fileUrlCache[fid];
      } else {
        const dataUrl = await window.HRStorage.getLocalFileBlob(fid);
        if (dataUrl) {
          state.fileUrlCache[fid] = dataUrl;
          img.src = dataUrl;
        }
      }
    }
  }

  async function openFilePreviewModal(fileObj) {
    if (!fileObj) return;
    const url = await resolveFileUrl(fileObj);
    const isImage = String(fileObj.mimeType || '').startsWith('image/');
    const isPdf = String(fileObj.mimeType || '').includes('pdf');

    let previewHtml = '';
    if (!url) {
      previewHtml = `<div class="empty-state"><strong>Pratinjau tidak tersedia</strong><p>File mungkin tersimpan di sesi lokal lain atau tautan tidak ditemukan.</p></div>`;
    } else if (isImage) {
      previewHtml = `<div style="text-align:center;background:#f8fafc;padding:12px;border-radius:12px;border:1px solid #e2e8f0;"><img src="${esc(url)}" alt="${esc(fileObj.fileName)}" style="max-width:100%;max-height:62vh;border-radius:8px;" /></div>`;
    } else if (isPdf && url.startsWith('data:')) {
      previewHtml = `<iframe src="${url}" style="width:100%;height:62vh;border:1px solid #e2e8f0;border-radius:10px;"></iframe>`;
    } else if (fileObj.webViewLink) {
      previewHtml = `
        <div class="empty-state">
          <strong>Dokumen Tersimpan di Google Drive</strong>
          <p>${esc(fileObj.fileName)} (${esc(fileObj.mimeType || 'Dokumen')})</p>
          <a href="${esc(fileObj.webViewLink)}" target="_blank" rel="noopener" class="btn btn-primary" style="margin-top:10px;">Buka File di Google Drive</a>
        </div>
      `;
    } else {
      previewHtml = `
        <div class="empty-state">
          <strong>${esc(fileObj.fileName)}</strong>
          <p>Ukuran: ${formatBytes(fileObj.sizeBytes)} &bull; Tipe: ${esc(fileObj.mimeType || 'File')}</p>
          <a href="${url}" download="${esc(fileObj.fileName)}" class="btn btn-primary" style="margin-top:10px;">Unduh File</a>
        </div>
      `;
    }

    const driveBtn = fileObj.webViewLink
      ? `<a href="${esc(fileObj.webViewLink)}" target="_blank" rel="noopener" class="btn btn-success">Buka di Google Drive</a>`
      : (url ? `<a href="${url}" download="${esc(fileObj.fileName || 'dokumen')}" class="btn btn-primary">Unduh File</a>` : '');

    openModal({
      title: fileObj.fileName || 'Pratinjau Dokumen',
      subtitle: `${fileObj.category || 'Dokumen'} • ${fileObj.isLocalDemo ? 'Tersimpan di Mode Demo Lokal' : 'Tersimpan di Google Drive'}`,
      bodyHtml: previewHtml,
      footerHtml: `${driveBtn}<button type="button" class="btn btn-secondary" data-close-modal>Tutup</button>`,
      size: 'modal-xl'
    });
  }

  function renderAttachmentChip(att, label = 'Lihat Lampiran') {
    if (!att) return '<span style="color:#94a3b8;font-size:12px;">-</span>';
    const jsonAttr = esc(JSON.stringify(att));
    return `
      <button type="button" class="btn btn-outline btn-xs btn-preview-attachment" data-att="${jsonAttr}">
        📎 ${esc(att.fileName ? (att.fileName.length > 22 ? att.fileName.slice(0, 20) + '…' : att.fileName) : label)}
      </button>
    `;
  }

  /* ==========================================================================
   * CONNECTION STATUS & LANDING PAGE
   * ========================================================================*/
  function updateConnectionIndicators() {
    const online = window.HRStorage.isOnlineMode();
    const landingBadge = $('#landing-conn-badge');
    if (landingBadge) {
      landingBadge.textContent = online ? 'Terhubung Google Apps Script & Google Drive' : 'Mode Demo Lokal Aktif';
      landingBadge.classList.toggle('online', online);
    }
    const demoBox = $('#demo-login-box');
    if (demoBox) {
      demoBox.classList.toggle('hidden', online);
    }

    const sidebarPill = $('#sidebar-storage-pill');
    const sidebarText = $('#sidebar-storage-text');
    if (sidebarPill && sidebarText) {
      sidebarPill.classList.toggle('online', online);
      sidebarText.textContent = online ? 'Google Sheets & Drive' : 'Mode Demo Lokal';
    }
  }

  function showLandingView() {
    $('#landing-view').classList.remove('hidden');
    $('#app-view').classList.add('hidden');
    updateConnectionIndicators();
    window.scrollTo(0, 0);
  }

  function showAppView() {
    $('#landing-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    updateConnectionIndicators();
    window.scrollTo(0, 0);

    const u = state.session.user;
    $('#sidebar-user-avatar').textContent = getInitials(u.name);
    $('#sidebar-user-name').textContent = u.name;
    $('#sidebar-user-role').textContent = `${u.role} • ${u.email}`;

    // Tampilkan/sembunyikan menu khusus Admin
    $$('.admin-only-block').forEach(el => {
      el.classList.toggle('hidden', !isAdmin());
    });
  }

  async function refreshAllData(silent = false) {
    if (!silent) setLoading(true, 'Memuat database HR...');
    try {
      const res = await window.HRStorage.getAllData();
      state.data = {
        meta: res.meta || {},
        masterData: res.masterData || {
          departments: [...(OPT.DEPARTMENTS || [])],
          employmentStatuses: [...(OPT.EMPLOYMENT_STATUS || [])],
          branches: [...(OPT.BRANCHES || [])],
          positions: [...(OPT.POSITIONS || [])],
          activeStatuses: [...(OPT.ACTIVE_STATUS || ['Aktif', 'Non-Aktif'])],
          grades: [...(OPT.GRADES || [])],
          leaveTypes: [...(OPT.LEAVE_TYPES || [])],
          overtimeActivityTypes: [...(OPT.OVERTIME_ACTIVITY_TYPES || ['Penggantian', 'Overtime', 'Kelebihan Jam Kerja'])],
          travelAllowances: []
        },
        employees: res.employees || [],
        attendance: res.attendance || [],
        leaves: res.leaves || [],
        overtimes: res.overtimes || [],
        performance: res.performance || [],
        development: res.development || [],
        businessTrips: res.businessTrips || [],
        assignmentLetters: res.assignmentLetters || [],
        payslips: res.payslips || [],
        overtimeRecaps: res.overtimeRecaps || [],
        files: res.files || [],
        users: res.users || []
      };
      renderCurrentRoute();
    } catch (err) {
      if (err.code === 'UNAUTHORIZED') {
        await window.HRStorage.logout();
        state.session = null;
        showLandingView();
        toast(err.message, 'error');
      } else {
        toast('Gagal memuat data: ' + err.message, 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  /* ==========================================================================
   * NAVIGATION & ROUTER
   * ========================================================================*/
  function navigate(route, opts = {}) {
    if ((route === 'users' || route === 'settings') && !isAdmin()) {
      toast('Akses ditolak. Menu ini khusus untuk Admin.', 'error');
      return;
    }
    state.route = route;
    if (opts.employeeId) state.selectedEmployeeId = opts.employeeId;
    if (opts.profileTab) state.profileTab = opts.profileTab;

    $$('.sidebar-link').forEach(btn => {
      const r = btn.getAttribute('data-route');
      btn.classList.toggle('active', r === route || (route === 'profile' && r === 'employees'));
    });

    closeMobileSidebar();
    window.scrollTo(0, 0);
    renderCurrentRoute();
  }

  function renderCurrentRoute() {
    const titleEl = $('#topbar-title');
    const subEl = $('#topbar-subtitle');

    if (state.route === 'dashboard') {
      titleEl.textContent = 'Dashboard HR';
      subEl.textContent = 'Ringkasan karyawan aktif, kontrak berakhir, dan statistik divisi';
      renderDashboard();
    } else if (state.route === 'employees') {
      titleEl.textContent = 'Database Karyawan';
      subEl.textContent = 'Klik profil karyawan untuk melihat detail 5 modul, absensi/cuti/lembur, dan kinerja';
      renderEmployeeList();
    } else if (state.route === 'profile') {
      const emp = state.data.employees.find(e => e.id === state.selectedEmployeeId);
      if (!emp) return navigate('employees');
      titleEl.textContent = 'Profil Karyawan';
      subEl.textContent = `${emp.employment.employeeCode || '-'} • ${emp.personal.fullName}`;
      renderEmployeeProfile(emp);
    } else if (state.route === 'documents') {
      titleEl.textContent = 'Dokumen Google Drive';
      subEl.textContent = 'Seluruh berkas kependudukan, SK, absensi, cuti, KPI, SP, dan sertifikat';
      renderDocumentsExplorer();
    } else if (state.route === 'overtimeRecap') {
      titleEl.textContent = 'Rekap Lembur';
      subEl.textContent = 'Rencana kegiatan lembur, penugasan personil, perhitungan biaya otomatis, dan persetujuan';
      renderOvertimeRecapPage();
    } else if (state.route === 'master') {
      titleEl.textContent = 'Master Data Organisasi';
      subEl.textContent = 'Kelola Departemen, Status Kerja, Perusahaan/Site, Jabatan/Posisi, Status Karyawan, Level/Grade & Allowance Dinas';
      renderMasterDataPage();
    } else if (state.route === 'users') {
      titleEl.textContent = 'Manajemen User Tim HR';
      subEl.textContent = 'Khusus Admin — kelola akun email yang dapat mengakses sistem HR';
      renderUsersPage();
    } else if (state.route === 'settings') {
      titleEl.textContent = 'Koneksi Google Drive & Pengaturan';
      subEl.textContent = 'Hubungkan aplikasi ke Google Sheets & Google Drive via Apps Script';
      renderSettingsPage();
    }

    hydrateLazyImages();
  }

  /* ==========================================================================
   * 1. DASHBOARD VIEW
   * ========================================================================*/
  function renderDashboard() {
    const emps = state.data.employees;
    const totalEmp = emps.length;
    const activeEmpCount = emps.filter(e => getEffectiveActiveStatus(e) === 'Aktif').length;
    const inactiveEmpCount = totalEmp - activeEmpCount;
    const tetapCount = emps.filter(e => e.employment.employmentStatus === 'Tetap').length;
    const kontrakCount = emps.filter(e => e.employment.employmentStatus === 'Kontrak/PKWT').length;
    const otherCount = totalEmp - tetapCount - kontrakCount;

    const expiring = emps.filter(e => {
      const d = daysUntil(e.employment.contractEndDate);
      return d !== null && d <= 45;
    });
    const probations = emps.filter(e => e.employment.probationStatus === 'Sedang Probation');

    const deptCounts = {};
    emps.forEach(e => {
      const d = e.employment.department || 'Lainnya';
      deptCounts[d] = (deptCounts[d] || 0) + 1;
    });
    const deptEntries = Object.entries(deptCounts).sort((a, b) => b[1] - a[1]);

    const statusCounts = {};
    emps.forEach(e => {
      const s = e.employment.employmentStatus || 'Lainnya';
      statusCounts[s] = (statusCounts[s] || 0) + 1;
    });

    const totalDocs = state.data.files.length;
    const pendingLeaves = state.data.leaves.filter(l => l.status === 'Menunggu').length;

    $('#main-content').innerHTML = `
      ${!window.HRStorage.isOnlineMode() ? `
        <div class="alert-inline alert-info" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:18px;">
          <span><strong>Mode Demo Lokal Aktif:</strong> Semua fitur dapat langsung dicoba. ${isAdmin() ? 'Hubungkan ke Google Drive & Google Sheets kapan saja melalui menu <strong>Koneksi Google Drive</strong>.' : 'Hubungi Admin HR untuk menghubungkan penyimpanan online Google Drive.'}</span>
          ${isAdmin() ? `<button type="button" class="btn btn-primary btn-xs" id="dash-go-settings">Hubungkan Google Drive</button>` : ''}
        </div>
      ` : ''}

      <div class="kpi-grid">
        <div class="kpi-card kpi-navy">
          <div>
            <div class="kpi-label">Total Karyawan</div>
            <div class="kpi-value">${totalEmp}</div>
            <div class="kpi-sub">${activeEmpCount} Aktif &bull; ${inactiveEmpCount} Non-Aktif (${tetapCount} Tetap)</div>
          </div>
          <div class="kpi-icon blue">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
        </div>
        <div class="kpi-card kpi-green">
          <div>
            <div class="kpi-label">Kontrak &le; 45 Hari / Probation</div>
            <div class="kpi-value">${expiring.length + probations.length}</div>
            <div class="kpi-sub">${expiring.length} kontrak hampir habis &bull; ${probations.length} probation</div>
          </div>
          <div class="kpi-icon amber">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
        </div>
        <div class="kpi-card kpi-teal">
          <div>
            <div class="kpi-label">Pengajuan Cuti &amp; Lembur</div>
            <div class="kpi-value">${state.data.leaves.length + state.data.overtimes.length}</div>
            <div class="kpi-sub">${pendingLeaves} cuti menunggu persetujuan</div>
          </div>
          <div class="kpi-icon purple">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
        </div>
        <div class="kpi-card kpi-forest">
          <div>
            <div class="kpi-label">Arsip Dokumen Drive</div>
            <div class="kpi-value">${totalDocs}</div>
            <div class="kpi-sub">${window.HRStorage.isOnlineMode() ? 'Tersinkron Google Drive' : 'Tersimpan lokal (Demo)'}</div>
          </div>
          <div class="kpi-icon teal">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Distribusi Departemen / Divisi</h3>
              <p>Komposisi karyawan berdasarkan struktur organisasi</p>
            </div>
          </div>
          <div class="card-body">
            ${deptEntries.length ? `
              <div class="bar-list">
                ${deptEntries.map(([dept, count]) => {
                  const pct = totalEmp ? Math.round((count / totalEmp) * 100) : 0;
                  return `
                    <div>
                      <div class="bar-item-head">
                        <span><strong>${esc(dept)}</strong></span>
                        <span>${count} orang (${pct}%)</span>
                      </div>
                      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<div class="empty-state">Belum ada data karyawan.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>Pengingat Kontrak &amp; Probation</h3>
              <p>Karyawan dengan akhir kontrak &le; 45 hari atau sedang masa percobaan</p>
            </div>
          </div>
          <div class="card-body">
            ${(expiring.length || probations.length) ? `
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${expiring.map(e => {
                  const d = daysUntil(e.employment.contractEndDate);
                  return `
                    <div class="dynamic-list-item" style="margin:0;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                      <div>
                        <strong>${esc(e.personal.fullName)}</strong>
                        <div style="font-size:12px;color:#64748b;">${esc(e.employment.position)} &bull; Akhir kontrak: ${formatDate(e.employment.contractEndDate)}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="badge ${d < 0 ? 'badge-red' : 'badge-amber'}">${d < 0 ? 'Lewat ' + Math.abs(d) + ' hr' : d + ' hari lagi'}</span>
                        <button type="button" class="btn btn-outline btn-xs btn-open-profile" data-emp-id="${esc(e.id)}">Profil</button>
                      </div>
                    </div>
                  `;
                }).join('')}
                ${probations.map(e => `
                  <div class="dynamic-list-item" style="margin:0;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                    <div>
                      <strong>${esc(e.personal.fullName)}</strong>
                      <div style="font-size:12px;color:#64748b;">Probation s/d ${formatDate(e.employment.probationEnd)} &bull; ${esc(e.employment.department)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="badge badge-blue">Probation</span>
                      <button type="button" class="btn btn-outline btn-xs btn-open-profile" data-emp-id="${esc(e.id)}">Profil</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : '<div class="empty-state"><strong>Semua kontrak aman</strong>Tidak ada kontrak yang berakhir dalam 45 hari ke depan.</div>'}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Daftar Karyawan Terbaru</h3>
            <p>Klik baris karyawan untuk membuka profil lengkap (termasuk Kehadiran/Cuti/Lembur &amp; Kinerja)</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="dash-view-all-emp">Lihat Semua Karyawan</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Karyawan</th>
                <th>NIP &amp; Jabatan</th>
                <th>Departemen &amp; Perusahaan / Site</th>
                <th>Status Kerja</th>
                <th>Status Karyawan</th>
                <th>Masa Kerja</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${emps.slice(0, 6).map(e => renderEmployeeTableRow(e)).join('') || `<tr><td colspan="7"><div class="empty-state">Belum ada karyawan. Klik "Tambah Karyawan" untuk memulai.</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const goSet = $('#dash-go-settings');
    if (goSet) goSet.addEventListener('click', () => navigate('settings'));
    const viewAll = $('#dash-view-all-emp');
    if (viewAll) viewAll.addEventListener('click', () => navigate('employees'));
    bindEmployeeRowEvents();
  }

  /* ==========================================================================
   * 2. EMPLOYEE LIST VIEW
   * ========================================================================*/
  function renderEmployeeTableRow(e) {
    const photo = e.personal.profilePhoto;
    const avatarHtml = photo
      ? `<img data-file-id="${esc(photo.id || '')}" data-preview-url="${esc(photo.previewUrl || '')}" alt="${esc(e.personal.fullName)}" />`
      : getInitials(e.personal.fullName);

    return `
      <tr class="clickable-row" data-emp-row="${esc(e.id)}">
        <td>
          <div class="emp-cell">
            <div class="avatar-circle">${avatarHtml}</div>
            <div class="emp-cell-info">
              <strong>${esc(e.personal.fullName)}</strong>
              <small>${esc(e.personal.workEmail || e.personal.personalEmail || '-')}</small>
            </div>
          </div>
        </td>
        <td>
          <strong>${esc(e.employment.position || '-')}</strong>
          <div style="font-size:12px;color:#64748b;">${esc(e.employment.employeeCode || '-')} &bull; ${esc(e.employment.grade || '-')}</div>
        </td>
        <td>
          <div>${esc(e.employment.department || '-')}</div>
          <div style="font-size:12px;color:#64748b;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">
            <span>${esc(e.employment.branch || '-')}</span>
            <span class="badge ${getEmployeePlacement(e) === 'Site' ? 'badge-teal' : 'badge-blue'}" style="font-size:10.5px;padding:1px 7px;">${esc(getEmployeePlacement(e))}</span>
          </div>
        </td>
        <td><span class="badge ${statusBadgeClass(e.employment.employmentStatus)}">${esc(e.employment.employmentStatus || '-')}</span></td>
        <td>
          <span class="badge ${statusBadgeClass(getEffectiveActiveStatus(e))}">${esc(getEffectiveActiveStatus(e))}</span>
          ${e.employment.resignDate ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">Keluar: ${formatDate(e.employment.resignDate)}</div>` : ''}
        </td>
        <td>
          <div>${calcTenure(e.employment.joinDate, e.employment.resignDate)}</div>
          <div style="font-size:11.5px;color:#64748b;">Masuk ${formatDate(e.employment.joinDate)}</div>
        </td>
        <td>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-primary btn-xs btn-open-profile" data-emp-id="${esc(e.id)}">Profil</button>
            <button type="button" class="btn btn-outline btn-xs btn-edit-emp" data-emp-id="${esc(e.id)}">Edit</button>
          </div>
        </td>
      </tr>
    `;
  }

  function renderEmployeeList() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.data.employees.filter(e => {
      const hay = [
        e.personal.fullName,
        e.personal.nik,
        e.personal.workEmail,
        e.personal.personalEmail,
        e.personal.phone,
        e.employment.employeeCode,
        e.employment.position,
        e.employment.department
      ].join(' ').toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (state.filterDept && e.employment.department !== state.filterDept) return false;
      if (state.filterStatus && e.employment.employmentStatus !== state.filterStatus) return false;
      if (state.filterActiveStatus && getEffectiveActiveStatus(e) !== state.filterActiveStatus) return false;
      if (state.filterBranch && e.employment.branch !== state.filterBranch) return false;
      if (state.filterPlacement && getEmployeePlacement(e) !== state.filterPlacement) return false;
      return true;
    });

    $('#main-content').innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>Direktori Karyawan (${filtered.length} dari ${state.data.employees.length})</h3>
            <p>Klik nama atau tombol <strong>Profil</strong> untuk membuka 5 modul lengkap termasuk form Kehadiran/Cuti/Lembur &amp; Kinerja/Pelatihan.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btn-export-csv">Ekspor CSV</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-list-add-emp">+ Tambah Karyawan</button>
          </div>
        </div>
        <div class="card-body">
          <div class="filter-bar">
            <div class="search-box">
              <span class="search-icon">🔍</span>
              <input type="text" id="emp-search-input" value="${esc(state.searchQuery)}" placeholder="Cari nama, NIP, NIK, email, atau jabatan..." />
            </div>
            <select id="emp-filter-dept">${renderSelectOptions(getMasterList('departments'), state.filterDept, 'Semua Departemen')}</select>
            <select id="emp-filter-status">${renderSelectOptions(getMasterList('employmentStatuses'), state.filterStatus, 'Semua Status Kerja')}</select>
            <select id="emp-filter-active-status">${renderSelectOptions(getMasterList('activeStatuses'), state.filterActiveStatus, 'Semua Status Karyawan')}</select>
            <select id="emp-filter-branch">${renderSelectOptions(getMasterList('branches'), state.filterBranch, 'Semua Perusahaan / Site')}</select>
            <select id="emp-filter-placement">${renderSelectOptions(OPT.PLACEMENTS || ['Head Office', 'Site'], state.filterPlacement, 'Semua Penempatan')}</select>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Karyawan</th>
                  <th>NIP &amp; Jabatan</th>
                  <th>Departemen &amp; Perusahaan / Site</th>
                  <th>Status Kerja</th>
                  <th>Status Karyawan</th>
                  <th>Masa Kerja</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map(e => renderEmployeeTableRow(e)).join('') : `
                  <tr><td colspan="7"><div class="empty-state"><strong>Tidak ada karyawan yang cocok</strong>Ubah kata kunci pencarian atau tambah karyawan baru.</div></td></tr>
                `}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $('#emp-search-input').addEventListener('input', e => {
      state.searchQuery = e.target.value;
      renderEmployeeList();
      const inp = $('#emp-search-input');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    $('#emp-filter-dept').addEventListener('change', e => { state.filterDept = e.target.value; renderEmployeeList(); });
    $('#emp-filter-status').addEventListener('change', e => { state.filterStatus = e.target.value; renderEmployeeList(); });
    $('#emp-filter-active-status').addEventListener('change', e => { state.filterActiveStatus = e.target.value; renderEmployeeList(); });
    $('#emp-filter-branch').addEventListener('change', e => { state.filterBranch = e.target.value; renderEmployeeList(); });
    const placeFilterEl = $('#emp-filter-placement');
    if (placeFilterEl) {
      placeFilterEl.addEventListener('change', e => { state.filterPlacement = e.target.value; renderEmployeeList(); });
    }
    $('#btn-list-add-emp').addEventListener('click', () => openEmployeeFormModal(null));
    $('#btn-export-csv').addEventListener('click', exportEmployeesCsv);

    bindEmployeeRowEvents();
  }

  function bindEmployeeRowEvents() {
    $$('[data-emp-row]').forEach(row => {
      row.addEventListener('click', ev => {
        if (ev.target.closest('button')) return;
        navigate('profile', { employeeId: row.getAttribute('data-emp-row'), profileTab: 'personal' });
      });
    });
    $$('.btn-open-profile').forEach(btn => {
      btn.addEventListener('click', () => {
        navigate('profile', { employeeId: btn.getAttribute('data-emp-id'), profileTab: 'personal' });
      });
    });
    $$('.btn-edit-emp').forEach(btn => {
      btn.addEventListener('click', () => {
        const emp = state.data.employees.find(e => e.id === btn.getAttribute('data-emp-id'));
        if (emp) openEmployeeFormModal(emp);
      });
    });
  }

  /* ==========================================================================
   * 3. EMPLOYEE PROFILE VIEW (5 MODUL LENGKAP)
   * ========================================================================*/
  function renderEmployeeProfile(emp) {
    const p = emp.personal || {};
    const em = emp.employment || {};
    const comp = emp.compensation || {};

    const photoHtml = p.profilePhoto
      ? `<img data-file-id="${esc(p.profilePhoto.id || '')}" data-preview-url="${esc(p.profilePhoto.previewUrl || '')}" alt="${esc(p.fullName)}" />`
      : getInitials(p.fullName);

    const canSeeComp = canAccessCompensation(emp);
    const tabs = [
      {
        id: 'personal',
        step: 'Modul 01',
        label: 'Data Pribadi & Identitas',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
      },
      {
        id: 'employment',
        step: 'Modul 02',
        label: 'Kepegawaian & Organisasi',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>'
      },
      ...(canSeeComp ? [{
        id: 'compensation',
        step: 'Modul 03',
        label: 'Kompensasi, Pajak & Tunjangan',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
      }] : []),
      {
        id: 'attendance',
        step: 'Modul 04',
        label: 'Kehadiran, Cuti & Lembur',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
      },
      {
        id: 'performance',
        step: 'Modul 05',
        label: 'Kinerja, Pelatihan & Karier',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>'
      },
      {
        id: 'businessTrips',
        step: 'Modul 06',
        label: 'Perjalanan Dinas',
        icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>'
      }
    ];

    if (state.profileTab === 'compensation' && !canSeeComp) {
      state.profileTab = 'personal';
    }

    let tabContentHtml = '';
    if (state.profileTab === 'personal') tabContentHtml = buildProfileTabPersonal(emp);
    else if (state.profileTab === 'employment') tabContentHtml = buildProfileTabEmployment(emp);
    else if (state.profileTab === 'compensation' && canSeeComp) tabContentHtml = buildProfileTabCompensation(emp);
    else if (state.profileTab === 'attendance') tabContentHtml = buildProfileTabAttendance(emp);
    else if (state.profileTab === 'performance') tabContentHtml = buildProfileTabPerformance(emp);
    else if (state.profileTab === 'businessTrips') tabContentHtml = buildProfileTabBusinessTrips(emp);

    $('#main-content').innerHTML = `
      <div style="margin-bottom:12px;">
        <button type="button" class="btn btn-outline btn-sm" id="btn-back-employees">&larr; Kembali ke Database Karyawan</button>
      </div>

      <div class="profile-banner">
        <div class="profile-banner-left">
          <div class="profile-photo-lg">${photoHtml}</div>
          <div>
            <h2>${esc(p.fullName)}</h2>
            <div class="profile-meta-line">
              <span><strong>${esc(em.employeeCode || '-')}</strong></span>
              <span>&bull;</span>
              <span>${esc(em.position || '-')}</span>
              <span>&bull;</span>
              <span>${esc(em.department || '-')}</span>
              <span>&bull;</span>
              <span class="badge ${statusBadgeClass(em.employmentStatus)}">${esc(em.employmentStatus || '-')}</span>
              <span class="badge ${statusBadgeClass(getEffectiveActiveStatus(emp))}">${esc(getEffectiveActiveStatus(emp))}</span>
            </div>
            <div class="profile-meta-line" style="margin-top:6px;font-size:12px;opacity:0.9;">
              <span>Penempatan: <strong>${esc(getEmployeePlacement(emp))}</strong></span>
              <span>&bull;</span>
              <span>Perusahaan / Site: ${esc(em.branch || '-')}</span>
              <span>&bull;</span>
              <span>Masa Kerja: ${calcTenure(em.joinDate, em.resignDate)}</span>
              <span>&bull;</span>
              <span>Atasan: ${esc(em.directManager || '-')}</span>
            </div>
          </div>
        </div>

        <div class="profile-banner-actions">
          ${emp.driveFolderUrl ? `<a href="${esc(emp.driveFolderUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">Folder Google Drive</a>` : ''}
          <button type="button" class="btn btn-outline btn-sm" id="btn-profile-edit" style="background:#fff;">Edit Data Karyawan</button>
          ${isAdmin() ? `<button type="button" class="btn btn-danger btn-sm" id="btn-profile-delete">Hapus</button>` : ''}
        </div>
      </div>

      <div class="profile-tabs-grid">
        ${tabs.map(t => `
          <button type="button" class="profile-tab-card ${state.profileTab === t.id ? 'active' : ''}" data-profile-tab="${t.id}">
            <span class="ptab-icon" aria-hidden="true">${t.icon}</span>
            <span class="ptab-text">
              <span class="ptab-step">${esc(t.step)}</span>
              <span class="ptab-label">${esc(t.label)}</span>
            </span>
          </button>
        `).join('')}
      </div>

      <div id="profile-tab-content">${tabContentHtml}</div>
    `;

    $('#btn-back-employees').addEventListener('click', () => navigate('employees'));
    $('#btn-profile-edit').addEventListener('click', () => openEmployeeFormModal(emp, state.profileTab === 'compensation' ? 'compensation' : (state.profileTab === 'employment' ? 'employment' : 'personal')));
    const delBtn = $('#btn-profile-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Hapus permanen data karyawan "${p.fullName}"?`)) return;
        setLoading(true, 'Menghapus karyawan...');
        try {
          await window.HRStorage.deleteEmployee(emp.id);
          toast('Data karyawan berhasil dihapus.', 'success');
          await refreshAllData(true);
          navigate('employees');
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    }

    $$('[data-profile-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.profileTab = btn.getAttribute('data-profile-tab');
        renderEmployeeProfile(emp);
        hydrateLazyImages();
      });
    });

    bindProfileTabInteractions(emp);
  }

  /* --- TAB 1: DATA PRIBADI & IDENTITAS --- */
  function buildProfileTabPersonal(emp) {
    const p = emp.personal || {};
    const docs = [
      { key: 'profilePhoto', label: 'Foto Profil', file: p.profilePhoto },
      { key: 'ktpPhoto', label: 'Foto KTP', file: p.ktpPhoto },
      { key: 'kkPhoto', label: 'Foto Kartu Keluarga (KK)', file: p.kkPhoto },
      { key: 'bpjsTkDoc', label: 'BPJS Ketenagakerjaan', file: p.bpjsTkDoc }
    ];

    return `
      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card">
          <div class="card-header"><h3>Identitas Dasar</h3></div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">Nama Lengkap</div><div class="info-value">${esc(p.fullName || '-')}</div></div>
              <div class="info-item"><div class="info-label">NIK / KTP</div><div class="info-value">${esc(p.nik || '-')}</div></div>
              <div class="info-item"><div class="info-label">NPWP</div><div class="info-value">${esc(p.npwp || '-')}</div></div>
              <div class="info-item"><div class="info-label">Tempat, Tanggal Lahir</div><div class="info-value">${esc(p.birthPlace || '-')}, ${formatDate(p.birthDate)}</div></div>
              <div class="info-item"><div class="info-label">Jenis Kelamin</div><div class="info-value">${esc(p.gender || '-')}</div></div>
              <div class="info-item"><div class="info-label">Status Pernikahan</div><div class="info-value">${esc(p.maritalStatus || '-')}</div></div>
              <div class="info-item"><div class="info-label">Agama</div><div class="info-value">${esc(p.religion || '-')}</div></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Kontak &amp; Kontak Darurat</h3></div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">No. Telepon / WhatsApp</div><div class="info-value">${esc(p.phone || '-')}</div></div>
              <div class="info-item"><div class="info-label">Email Kantor</div><div class="info-value">${esc(p.workEmail || '-')}</div></div>
              <div class="info-item"><div class="info-label">Email Pribadi</div><div class="info-value">${esc(p.personalEmail || '-')}</div></div>
              <div class="info-item"><div class="info-label">Kontak Darurat</div><div class="info-value">${esc(p.emergencyContactName || '-')} (${esc(p.emergencyContactRelation || '-')}) ${p.emergencyContactPhone ? '• ' + esc(p.emergencyContactPhone) : ''}</div></div>
              <div class="info-item" style="grid-column:span 2;"><div class="info-label">Alamat KTP</div><div class="info-value">${esc(p.ktpAddress || '-')}</div></div>
              <div class="info-item" style="grid-column:span 2;"><div class="info-label">Alamat Domisili</div><div class="info-value">${esc(p.domicileAddress || '-')}</div></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Dokumen &amp; Kependudukan (Google Drive)</h3>
            <p>Foto profil, KTP, Kartu Keluarga (KK), dan dokumen BPJS Ketenagakerjaan karyawan</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-edit-docs-shortcut">Unggah / Ganti Dokumen</button>
        </div>
        <div class="card-body">
          <div class="doc-card-grid">
            ${docs.map(d => {
              const f = d.file;
              const isImg = f && String(f.mimeType || '').startsWith('image/');
              return `
                <div class="doc-preview-card">
                  <div class="doc-thumb ${f ? 'btn-preview-attachment' : ''}" ${f ? `data-att="${esc(JSON.stringify(f))}"` : ''}>
                    ${f
                      ? (isImg
                          ? `<img data-file-id="${esc(f.id || '')}" data-preview-url="${esc(f.previewUrl || '')}" alt="${esc(d.label)}" />`
                          : `<div style="text-align:center;padding:12px;"><strong>📄 ${esc(f.fileName)}</strong><div style="font-size:11px;margin-top:4px;">Klik untuk pratinjau</div></div>`)
                      : '<span>Belum diunggah</span>'}
                  </div>
                  <div class="doc-meta">
                    <div>
                      <strong>${esc(d.label)}</strong>
                      <small>${f ? esc(f.fileName) : 'Belum ada file'}</small>
                    </div>
                    ${f ? `<button type="button" class="btn btn-outline btn-xs btn-preview-attachment" data-att="${esc(JSON.stringify(f))}">Lihat</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /* --- TAB 2: KEPEGAWAIAN & STRUKTUR ORGANISASI --- */
  function buildProfileTabEmployment(emp) {
    const em = emp.employment || {};
    const history = em.careerHistory || [];

    return `
      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card">
          <div class="card-header"><h3>Status &amp; Jabatan</h3></div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">NIP</div><div class="info-value">${esc(em.employeeCode || '-')}</div></div>
              <div class="info-item"><div class="info-label">Jabatan / Posisi</div><div class="info-value">${esc(em.position || '-')}</div></div>
              <div class="info-item"><div class="info-label">Departemen / Divisi</div><div class="info-value">${esc(em.department || '-')}</div></div>
              <div class="info-item"><div class="info-label">Perusahaan / Site</div><div class="info-value">${esc(em.branch || '-')}</div></div>
              <div class="info-item"><div class="info-label">Penempatan Karyawan</div><div class="info-value"><span class="badge ${getEmployeePlacement(emp) === 'Site' ? 'badge-teal' : 'badge-blue'}">${esc(getEmployeePlacement(emp))}</span></div></div>
              <div class="info-item"><div class="info-label">Level / Grade</div><div class="info-value">${esc(em.grade || '-')}</div></div>
              <div class="info-item"><div class="info-label">Atasan Langsung</div><div class="info-value">${esc(em.directManager || '-')}</div></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Masa Kerja, Probation &amp; Kontrak</h3></div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">Tanggal Masuk</div><div class="info-value">${formatDate(em.joinDate)} (${calcTenure(em.joinDate, em.resignDate)})</div></div>
              <div class="info-item"><div class="info-label">Status Kerja</div><div class="info-value"><span class="badge ${statusBadgeClass(em.employmentStatus)}">${esc(em.employmentStatus || '-')}</span></div></div>
              <div class="info-item">
                <div class="info-label">Status Karyawan</div>
                <div class="info-value">
                  <span class="badge ${statusBadgeClass(getEffectiveActiveStatus(emp))}">${esc(getEffectiveActiveStatus(emp))}</span>
                  ${em.resignDate
                    ? (em.resignDate <= getTodayIso()
                        ? '<div style="font-size:11.5px;color:#c93434;margin-top:3px;">Otomatis Non-Aktif berdasarkan Tanggal Keluar</div>'
                        : `<div style="font-size:11.5px;color:#c87a10;margin-top:3px;">Otomatis menjadi Non-Aktif pada ${formatDate(em.resignDate)}</div>`)
                    : ''}
                </div>
              </div>
              <div class="info-item"><div class="info-label">Tanggal Keluar / Resign</div><div class="info-value">${em.resignDate ? formatDate(em.resignDate) : '-'}</div></div>
              <div class="info-item"><div class="info-label">Status Probation</div><div class="info-value">${esc(em.probationStatus || '-')}</div></div>
              <div class="info-item"><div class="info-label">Periode Probation</div><div class="info-value">${em.probationStart ? `${formatDate(em.probationStart)} s/d ${formatDate(em.probationEnd)}` : '-'}</div></div>
              <div class="info-item"><div class="info-label">Tanggal Perpanjangan / Akhir Kontrak</div><div class="info-value">${formatDate(em.contractEndDate)}</div></div>
              <div class="info-item"><div class="info-label">Kuota Cuti Tahunan</div><div class="info-value">${em.annualLeaveQuota !== undefined ? em.annualLeaveQuota : 12} hari / tahun</div></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Riwayat Mutasi, Promosi &amp; Demosi</h3>
            <p>Catatan perubahan jabatan, divisi, atau perpanjangan kontrak karyawan</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-edit-career-shortcut">Kelola Riwayat</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Tanggal Efektif</th>
                <th>Jenis Perubahan</th>
                <th>Dari (Jabatan / Divisi)</th>
                <th>Menjadi (Jabatan / Divisi)</th>
                <th>Keterangan</th>
                <th>Dokumen SK</th>
              </tr>
            </thead>
            <tbody>
              ${history.length ? history.map(h => `
                <tr>
                  <td>${formatDate(h.date)}</td>
                  <td><span class="badge badge-blue">${esc(h.type)}</span></td>
                  <td>${esc(h.fromRole || '-')}</td>
                  <td><strong>${esc(h.toRole || '-')}</strong></td>
                  <td>${esc(h.notes || '-')}</td>
                  <td>${renderAttachmentChip(h.attachment, 'SK')}</td>
                </tr>
              `).join('') : `<tr><td colspan="6"><div class="empty-state">Belum ada riwayat mutasi, promosi, atau demosi.</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* --- TAB 3: KOMPENSASI, PAJAK & TUNJANGAN + SLIP GAJI (ADMIN SEMUA | HR STAFF KHUSUS SITE) --- */
  function buildProfileTabCompensation(emp) {
    const c = emp.compensation || {};
    const totalGross =
      (Number(c.baseSalary) || 0) +
      (Number(c.fixedAllowance) || 0) +
      (Number(c.variableAllowance) || 0) +
      (Number(c.bonusCommission) || 0) +
      (Number(c.taxAllowance) || 0) +
      (Number(c.bpjsHealthAllowance) || 0) +
      (Number(c.bpjsEmploymentAllowance) || 0);
    const salaryHistory = c.salaryHistory || [];
    const loans = c.loans || [];
    const payslipList = (state.data.payslips || [])
      .filter(ps => ps.employeeId === emp.id)
      .sort((a, b) => String(b.period || '').localeCompare(String(a.period || '')));
    const canEditThis = canAccessCompensation(emp);

    let subBody = '';
    if (state.profileSubTab3 === 'payslips') {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Riwayat &amp; Form Slip Gaji Karyawan</h3>
              <p>Buat Slip Gaji manual atau hasil distribusi Bulk Upload berdasarkan NIK — siap cetak / unduh format PDF (A4)</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-ps-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-payslip">+ Buat Slip Gaji</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Periode &amp; Tgl Bayar</th>
                  <th>Total Pendapatan</th>
                  <th>Total Potongan</th>
                  <th>Take Home Pay (Gaji Bersih)</th>
                  <th>Sumber</th>
                  <th>Catatan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${payslipList.length ? payslipList.map(ps => `
                  <tr>
                    <td>
                      <strong>${esc(formatPeriodId(ps.period))}</strong>
                      <div style="font-size:12px;color:#64748b;">Bayar: ${formatDate(ps.payDate)}</div>
                    </td>
                    <td>${formatRupiah(ps.totalEarnings)}</td>
                    <td style="color:#c93434;">${formatRupiah(ps.totalDeductions)}</td>
                    <td><strong style="color:#233d7e;font-size:14px;">${formatRupiah(ps.takeHomePay)}</strong></td>
                    <td><span class="badge ${ps.source === 'Bulk Upload' ? 'badge-teal' : 'badge-blue'}">${esc(ps.source || 'Manual')}</span></td>
                    <td style="max-width:200px;">${esc(ps.notes || '-')}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-ps" data-id="${esc(ps.id)}">Edit</button>
                        <button type="button" class="btn btn-success btn-xs btn-print-ps" data-id="${esc(ps.id)}">Print PDF</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="payslips" data-id="${esc(ps.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state"><strong>Belum ada Slip Gaji</strong>Klik "+ Buat Slip Gaji" atau distribusikan melalui Master Data &rarr; Bulk Upload Slip Gaji.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      subBody = `
        <div class="grid-2" style="margin-bottom:18px;">
          <div class="card">
            <div class="card-header"><h3>Gaji &amp; Tunjangan</h3></div>
            <div class="card-body">
              <div class="info-grid">
                <div class="info-item"><div class="info-label">Gaji Pokok</div><div class="info-value">${formatRupiah(c.baseSalary)}</div></div>
                <div class="info-item"><div class="info-label">Tunjangan Tetap</div><div class="info-value">${formatRupiah(c.fixedAllowance)}</div></div>
                <div class="info-item"><div class="info-label">Tunjangan Tidak Tetap</div><div class="info-value">${formatRupiah(c.variableAllowance)}</div></div>
                <div class="info-item"><div class="info-label">Bonus / Komisi</div><div class="info-value">${formatRupiah(c.bonusCommission)}</div></div>
                <div class="info-item"><div class="info-label">Tunjangan Pajak</div><div class="info-value">${formatRupiah(c.taxAllowance)}</div></div>
                <div class="info-item"><div class="info-label">Tunjangan BPJS Kesehatan</div><div class="info-value">${formatRupiah(c.bpjsHealthAllowance)}</div></div>
                <div class="info-item"><div class="info-label">Tunjangan BPJS Ketenagakerjaan</div><div class="info-value">${formatRupiah(c.bpjsEmploymentAllowance)}</div></div>
                <div class="info-item" style="grid-column:span 2;background:#f0fdf4;padding:12px;border-radius:10px;border:1px solid #bbf7d0;">
                  <div class="info-label" style="color:#15803d;">Estimasi Total Kompensasi Gross / Bulan</div>
                  <div class="info-value" style="font-size:20px;color:#166534;">${formatRupiah(totalGross)}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><h3>Rekening &amp; Kepatuhan Pajak / BPJS</h3></div>
            <div class="card-body">
              <div class="info-grid">
                <div class="info-item"><div class="info-label">Bank Penggajian</div><div class="info-value">${esc(c.bankName || '-')}</div></div>
                <div class="info-item"><div class="info-label">Nomor Rekening</div><div class="info-value">${esc(c.bankAccountNumber || '-')}</div></div>
                <div class="info-item"><div class="info-label">Atas Nama Rekening</div><div class="info-value">${esc(c.bankAccountHolder || '-')}</div></div>
                <div class="info-item"><div class="info-label">Status PTKP</div><div class="info-value"><span class="badge badge-blue">${esc(c.ptkpStatus || '-')}</span></div></div>
                <div class="info-item"><div class="info-label">No. BPJS Kesehatan</div><div class="info-value">${esc(c.bpjsHealthNumber || '-')}</div></div>
                <div class="info-item"><div class="info-label">No. BPJS Ketenagakerjaan</div><div class="info-value">${esc(c.bpjsEmploymentNumber || '-')}</div></div>
              </div>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header"><h3>Riwayat Kenaikan Gaji</h3></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Tanggal</th><th>Gaji Lama</th><th>Gaji Baru</th><th>Keterangan</th></tr></thead>
                <tbody>
                  ${salaryHistory.length ? salaryHistory.map(s => `
                    <tr>
                      <td>${formatDate(s.date)}</td>
                      <td>${formatRupiah(s.previousSalary)}</td>
                      <td><strong>${formatRupiah(s.newSalary)}</strong></td>
                      <td>${esc(s.notes || '-')}</td>
                    </tr>
                  `).join('') : `<tr><td colspan="4"><div class="empty-state">Belum ada riwayat kenaikan gaji.</div></td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><h3>Potongan Pinjaman / Kasbon</h3></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Jenis</th><th>Total</th><th>Potongan/Bln</th><th>Sisa</th><th>Status</th></tr></thead>
                <tbody>
                  ${loans.length ? loans.map(l => `
                    <tr>
                      <td><strong>${esc(l.type)}</strong><div style="font-size:11.5px;color:#64748b;">${esc(l.notes || '')}</div></td>
                      <td>${formatRupiah(l.totalAmount)}</td>
                      <td>${formatRupiah(l.monthlyDeduction)}</td>
                      <td>${formatRupiah(l.remainingAmount)}</td>
                      <td><span class="badge ${statusBadgeClass(l.status)}">${esc(l.status)}</span></td>
                    </tr>
                  `).join('') : `<tr><td colspan="5"><div class="empty-state">Tidak ada pinjaman atau kasbon aktif.</div></td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    return `
      ${!canEditThis ? `
        <div class="admin-lock-banner">
          <span style="font-size:20px;">🔒</span>
          <div>
            <strong>Akses Terbatas Admin:</strong> Data Kompensasi, Pajak &amp; Tunjangan karyawan <strong>Head Office</strong> hanya dapat diakses oleh user dengan role <strong>Admin</strong>.
          </div>
        </div>
      ` : ''}

      <div class="subtabs-bar" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="subtab-btn ${state.profileSubTab3 === 'summary' ? 'active' : ''}" data-sub3="summary">Gaji, Pajak &amp; Tunjangan</button>
          <button type="button" class="subtab-btn ${state.profileSubTab3 === 'payslips' ? 'active' : ''}" data-sub3="payslips">Slip Gaji (${payslipList.length})</button>
        </div>
        ${canEditThis ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" id="btn-quick-payslip">📄 + Form Slip Gaji</button>
            <button type="button" class="btn btn-primary btn-xs" id="btn-edit-comp-admin">Edit Gaji &amp; Tunjangan</button>
          </div>
        ` : ''}
      </div>

      ${subBody}
    `;
  }

  /* --- TAB 4: KEHADIRAN, CUTI & LEMBUR (FORM TERPISAH + UPLOAD FILE) --- */
  function buildProfileTabAttendance(emp) {
    const attList = state.data.attendance.filter(a => a.employeeId === emp.id);
    const leaveList = state.data.leaves.filter(l => l.employeeId === emp.id);
    const otList = state.data.overtimes.filter(o => o.employeeId === emp.id);

    const annualQuota = Number(emp.employment.annualLeaveQuota !== undefined ? emp.employment.annualLeaveQuota : 12);
    const usedAnnual = leaveList
      .filter(l => l.leaveType === 'Cuti Tahunan' && l.status === 'Disetujui')
      .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
    const remainingAnnual = Math.max(0, annualQuota - usedAnnual);
    const totalOtHours = otList
      .filter(o => o.status === 'Disetujui')
      .reduce((sum, o) => sum + (Number(o.hours) || 0), 0);
    const lateCount = attList.filter(a => a.status === 'Terlambat' || Number(a.lateMinutes) > 0).length;

    let subBody = '';
    if (state.profileSubTab4 === 'attendance') {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Waktu Kerja, Shift &amp; Rekam Absensi</h3>
              <p>Jadwal shift, rekam check-in/check-out, keterlambatan, dan ketidakhadiran</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-att-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-attendance">+ Tambah Catatan Absensi / Shift</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tanggal</th><th>Jadwal Shift</th><th>Check-in / Out</th><th>Status &amp; Telat</th><th>Catatan</th><th>Lampiran</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${attList.length ? attList.map(a => `
                  <tr>
                    <td><strong>${formatDate(a.date)}</strong></td>
                    <td>${esc(a.shift || '-')}</td>
                    <td>${esc(a.checkIn || '-')} &ndash; ${esc(a.checkOut || '-')}</td>
                    <td>
                      <span class="badge ${statusBadgeClass(a.status)}">${esc(a.status)}</span>
                      ${Number(a.lateMinutes) > 0 ? `<div style="font-size:11.5px;color:#dc2626;margin-top:2px;">Telat ${a.lateMinutes} menit</div>` : ''}
                    </td>
                    <td>${esc(a.notes || '-')}</td>
                    <td>${renderAttachmentChip(a.attachment)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-att" data-id="${esc(a.id)}">Edit</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="attendance" data-id="${esc(a.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state">Belum ada catatan kehadiran / shift untuk karyawan ini.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (state.profileSubTab4 === 'leaves') {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Riwayat Cuti &amp; Izin</h3>
              <p>Cuti tahunan, cuti sakit, cuti melahirkan, dan izin khusus (termasuk unggah surat dokter/form)</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-leave-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-leave">+ Tambah Cuti / Izin</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Jenis Cuti / Izin</th><th>Periode</th><th>Durasi</th><th>Status</th><th>Alasan</th><th>Lampiran</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${leaveList.length ? leaveList.map(l => `
                  <tr>
                    <td><strong>${esc(l.leaveType)}</strong></td>
                    <td>${formatDate(l.startDate)} &ndash; ${formatDate(l.endDate)}</td>
                    <td>${esc(l.days)} hari</td>
                    <td><span class="badge ${statusBadgeClass(l.status)}">${esc(l.status)}</span></td>
                    <td>${esc(l.reason || '-')}</td>
                    <td>${renderAttachmentChip(l.attachment)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-leave" data-id="${esc(l.id)}">Edit</button>
                        <button type="button" class="btn btn-success btn-xs btn-print-leave" data-id="${esc(l.id)}">Print</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="leaves" data-id="${esc(l.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state">Belum ada riwayat cuti atau izin.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Pengajuan &amp; Jam Lembur</h3>
              <p>Catatan lembur karyawan beserta lampiran Surat Perintah Lembur (SPL)</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-ot-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-overtime">+ Tambah Pengajuan Lembur</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tanggal</th><th>Jam Mulai &ndash; Selesai</th><th>Total Jam</th><th>Status</th><th>Pekerjaan / Keperluan</th><th>Lampiran SPL</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${otList.length ? otList.map(o => `
                  <tr>
                    <td><strong>${formatDate(o.date)}</strong></td>
                    <td>${esc(o.startTime)} &ndash; ${esc(o.endTime)}</td>
                    <td><strong>${esc(o.hours)} jam</strong></td>
                    <td><span class="badge ${statusBadgeClass(o.status)}">${esc(o.status)}</span></td>
                    <td>${esc(o.taskDescription || '-')}</td>
                    <td>${renderAttachmentChip(o.attachment)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-ot" data-id="${esc(o.id)}">Edit</button>
                        <button type="button" class="btn btn-success btn-xs btn-print-ot" data-id="${esc(o.id)}">Print</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="overtimes" data-id="${esc(o.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state">Belum ada catatan pengajuan lembur.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="quota-strip">
        <div class="quota-box highlight">
          <small>Sisa Kuota Cuti Tahunan</small>
          <strong>${remainingAnnual} hari</strong>
          <small style="margin-top:2px;">Terpakai ${usedAnnual} dari ${annualQuota} hari</small>
        </div>
        <div class="quota-box">
          <small>Total Rekam Absensi</small>
          <strong>${attList.length}</strong>
          <small style="margin-top:2px;">${lateCount} catatan keterlambatan</small>
        </div>
        <div class="quota-box q-teal">
          <small>Riwayat Cuti &amp; Izin</small>
          <strong>${leaveList.length}</strong>
          <small style="margin-top:2px;">Semua jenis cuti/izin</small>
        </div>
        <div class="quota-box q-forest">
          <small>Total Jam Lembur Disetujui</small>
          <strong>${totalOtHours} jam</strong>
          <small style="margin-top:2px;">${otList.length} pengajuan lembur</small>
        </div>
      </div>

      <div class="subtabs-bar" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="subtab-btn ${state.profileSubTab4 === 'attendance' ? 'active' : ''}" data-sub4="attendance">Absensi &amp; Shift (${attList.length})</button>
          <button type="button" class="subtab-btn ${state.profileSubTab4 === 'leaves' ? 'active' : ''}" data-sub4="leaves">Cuti &amp; Izin (${leaveList.length})</button>
          <button type="button" class="subtab-btn ${state.profileSubTab4 === 'overtimes' ? 'active' : ''}" data-sub4="overtimes">Pengajuan Lembur (${otList.length})</button>
        </div>
        <button type="button" class="btn btn-success btn-xs" id="btn-export-mod4-all-csv">⬇ Download Semua CSV (Kehadiran, Cuti &amp; Lembur)</button>
      </div>

      ${subBody}
    `;
  }

  /* --- TAB 5: KINERJA, PELATIHAN & RIWAYAT KARIER (FORM TERPISAH + UPLOAD FILE) --- */
  function buildProfileTabPerformance(emp) {
    const perfList = state.data.performance.filter(x => x.employeeId === emp.id);
    const devList = state.data.development.filter(x => x.employeeId === emp.id);

    let subBody = '';
    if (state.profileSubTab5 === 'performance') {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Evaluasi Kinerja (KPI/OKR), Pencapaian &amp; Surat Peringatan (SP)</h3>
              <p>Tambahkan hasil evaluasi, catatan prestasi, atau pelanggaran/SP beserta dokumen pendukung</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-perf-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-performance">+ Tambah Evaluasi / Pencapaian / SP</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tanggal &amp; Periode</th><th>Kategori</th><th>Nilai / Predikat / SP</th><th>Penilai</th><th>Ringkasan Catatan</th><th>Dokumen</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${perfList.length ? perfList.map(x => `
                  <tr>
                    <td><strong>${formatDate(x.date)}</strong><div style="font-size:12px;color:#64748b;">${esc(x.period || '-')}</div></td>
                    <td><span class="badge ${x.category.includes('SP') ? 'badge-red' : (x.category.includes('Pencapaian') ? 'badge-teal' : 'badge-blue')}">${esc(x.category)}</span></td>
                    <td>
                      <strong>${esc(x.spLevel || x.rating || '-')}</strong>
                      ${x.score && x.score !== '-' ? `<div style="font-size:12px;color:#64748b;">Skor: ${esc(x.score)}</div>` : ''}
                    </td>
                    <td>${esc(x.evaluator || '-')}</td>
                    <td style="max-width:280px;">${esc(x.summary || '-')}</td>
                    <td>${renderAttachmentChip(x.attachment)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-perf" data-id="${esc(x.id)}">Edit</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="performance" data-id="${esc(x.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state">Belum ada data evaluasi kinerja, pencapaian, atau SP.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Pendidikan, Sertifikasi, Pelatihan &amp; Onboarding / Offboarding</h3>
              <p>Riwayat pengembangan kompetensi dan dokumen serah terima onboarding/offboarding</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-dev-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-development">+ Tambah Pendidikan / Pelatihan / Karier</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Kategori</th><th>Judul / Program / Jurusan</th><th>Institusi / Penyelenggara</th><th>Tanggal &amp; Berlaku</th><th>Catatan</th><th>Dokumen</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${devList.length ? devList.map(x => `
                  <tr>
                    <td><span class="badge ${x.category === 'Offboarding' ? 'badge-amber' : 'badge-purple'}">${esc(x.category)}</span></td>
                    <td>
                      <strong>${esc(x.title)}</strong>
                      ${x.educationLevel ? `<div style="font-size:12px;color:#64748b;">Jenjang: ${esc(x.educationLevel)}</div>` : ''}
                    </td>
                    <td>${esc(x.institution || '-')}</td>
                    <td>
                      <div>${formatDate(x.date)}</div>
                      ${x.validUntil ? `<div style="font-size:11.5px;color:#64748b;">Berlaku s/d ${formatDate(x.validUntil)}</div>` : ''}
                    </td>
                    <td style="max-width:250px;">${esc(x.notes || '-')}</td>
                    <td>${renderAttachmentChip(x.attachment)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-dev" data-id="${esc(x.id)}">Edit</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="development" data-id="${esc(x.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state">Belum ada riwayat pendidikan, sertifikasi, pelatihan, atau onboarding/offboarding.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="subtabs-bar" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="subtab-btn ${state.profileSubTab5 === 'performance' ? 'active' : ''}" data-sub5="performance">Evaluasi, KPI/OKR, Pencapaian &amp; SP (${perfList.length})</button>
          <button type="button" class="subtab-btn ${state.profileSubTab5 === 'development' ? 'active' : ''}" data-sub5="development">Pendidikan, Sertifikasi, Pelatihan &amp; On/Offboarding (${devList.length})</button>
        </div>
        <button type="button" class="btn btn-success btn-xs" id="btn-export-mod5-all-csv">⬇ Download Semua CSV (Kinerja, Pelatihan &amp; Karier)</button>
      </div>
      ${subBody}
    `;
  }

  /* --- TAB 6: PERJALANAN DINAS (FORM TERPISAH + AUTO ALLOWANCE + BIAYA LAINNYA + EDIT + PRINT PDF) --- */
  function getTripGrandTotal(t) {
    if (!t) return 0;
    const travel = Number(t.totalAllowance) || ((Number(t.days) || 0) * (Number(t.dailyAllowance) || 0));
    const other = t.otherTotal !== undefined
      ? Number(t.otherTotal) || 0
      : (Array.isArray(t.otherExpenses) ? t.otherExpenses.reduce((s, x) => s + (Number(x.amount) || 0), 0) : 0);
    return t.grandTotal !== undefined ? Number(t.grandTotal) || 0 : (travel + other);
  }

  function buildProfileTabBusinessTrips(emp) {
    const tripList = (state.data.businessTrips || []).filter(t => t.employeeId === emp.id);
    const letterList = (state.data.assignmentLetters || []).filter(a => a.employeeId === emp.id);
    const totalTrips = tripList.length;
    const totalDays = tripList.reduce((sum, t) => sum + (Number(t.days) || 0), 0);
    const approvedTotal = tripList
      .filter(t => t.status === 'Disetujui' || t.status === 'Selesai')
      .reduce((sum, t) => sum + getTripGrandTotal(t), 0);
    const currentGrade = (emp.employment && emp.employment.grade) || '-';

    let subBody = '';
    if (state.profileSubTab6 === 'letters') {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Pembuatan &amp; Arsip Surat Tugas</h3>
              <p>Buat Surat Tugas resmi PT Bumiyasa Indonesia Energi yang siap cetak / unduh dalam format PDF</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-assignment-letter">+ Buat Surat Tugas</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tanggal Surat</th>
                  <th>Yang Ditugaskan</th>
                  <th>Tanggal Perjalanan</th>
                  <th>Tujuan Perjalanan</th>
                  <th>Kegiatan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${letterList.length ? letterList.map(st => `
                  <tr>
                    <td>
                      <strong>${formatDateLongId(st.issueDate)}</strong>
                      ${st.letterNumber ? `<div style="font-size:11.5px;color:#64748b;">${esc(st.letterNumber)}</div>` : ''}
                    </td>
                    <td>
                      <strong>${esc(st.assigneeName || '-')}</strong>
                      <div style="font-size:12px;color:#64748b;">${esc(st.assigneePosition || '-')}</div>
                    </td>
                    <td>${esc(st.travelDate || '-')}</td>
                    <td><strong>${esc(st.destination || '-')}</strong></td>
                    <td style="max-width:240px;">${esc(st.activity || '-')}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-st" data-id="${esc(st.id)}">Edit</button>
                        <button type="button" class="btn btn-success btn-xs btn-print-st" data-id="${esc(st.id)}">Print PDF</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="assignmentLetters" data-id="${esc(st.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="6"><div class="empty-state"><strong>Belum ada Surat Tugas</strong>Klik "+ Buat Surat Tugas" untuk membuat Surat Tugas resmi PT Bumiyasa Indonesia Energi.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      subBody = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Riwayat &amp; Pembuatan Perjalanan Dinas</h3>
              <p>Tujuan dipilih dari Master Data Perusahaan/Site, Allowance terisi otomatis sesuai Level/Grade &amp; Tujuan, plus rincian Biaya Lainnya</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-bt-csv">⬇ Download CSV</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-business-trip">+ Buat Perjalanan Dinas</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>No. Surat &amp; Tanggal</th>
                  <th>Tujuan (Perusahaan / Site)</th>
                  <th>Durasi</th>
                  <th>Allowance / Hari</th>
                  <th>Biaya Lainnya</th>
                  <th>Total Keseluruhan</th>
                  <th>Keperluan / Agenda</th>
                  <th>Status</th>
                  <th>Lampiran</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${tripList.length ? tripList.map(t => {
                  const travelSub = Number(t.totalAllowance) || ((Number(t.days) || 0) * (Number(t.dailyAllowance) || 0));
                  const otherList = Array.isArray(t.otherExpenses) ? t.otherExpenses : [];
                  const otherSub = otherList.reduce((s, x) => s + (Number(x.amount) || 0), 0);
                  const grandTotal = getTripGrandTotal(t);
                  return `
                    <tr>
                      <td>
                        <strong>${esc(t.letterNumber || '-')}</strong>
                        <div style="font-size:12px;color:#64748b;">${formatDate(t.startDate)} &ndash; ${formatDate(t.endDate)}</div>
                      </td>
                      <td>
                        <strong>${esc(t.destination || '-')}</strong>
                        <div style="font-size:11.5px;color:#64748b;">${esc(t.grade || currentGrade)}</div>
                      </td>
                      <td>${esc(t.days)} hari</td>
                      <td>
                        <div>${formatRupiah(t.dailyAllowance)}</div>
                        <div style="font-size:11px;color:#64748b;">Sub: ${formatRupiah(travelSub)}</div>
                      </td>
                      <td>
                        ${otherSub > 0
                          ? `<strong>${formatRupiah(otherSub)}</strong><div style="font-size:11px;color:#64748b;">${otherList.length} item lainnya</div>`
                          : '<span style="color:#94a3b8;font-size:12px;">-</span>'}
                      </td>
                      <td><strong style="color:#233d7e;">${formatRupiah(grandTotal)}</strong></td>
                      <td style="max-width:200px;">${esc(t.purpose || '-')}</td>
                      <td><span class="badge ${statusBadgeClass(t.status === 'Selesai' ? 'Disetujui' : t.status)}">${esc(t.status)}</span></td>
                      <td>${renderAttachmentChip(t.attachment)}</td>
                      <td>
                        <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                          <button type="button" class="btn btn-outline btn-xs btn-edit-bt" data-id="${esc(t.id)}">Edit</button>
                          <button type="button" class="btn btn-success btn-xs btn-print-bt" data-id="${esc(t.id)}">Print</button>
                          <button type="button" class="btn btn-danger-soft btn-xs btn-del-sub" data-col="businessTrips" data-id="${esc(t.id)}">Hapus</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `<tr><td colspan="10"><div class="empty-state"><strong>Belum ada catatan Perjalanan Dinas</strong>Klik "+ Buat Perjalanan Dinas" untuk membuat pengajuan dengan perhitungan Allowance otomatis.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="quota-strip">
        <div class="quota-box highlight">
          <small>Total Perjalanan Dinas</small>
          <strong>${totalTrips}</strong>
          <small style="margin-top:2px;">${letterList.length} Surat Tugas diterbitkan</small>
        </div>
        <div class="quota-box">
          <small>Total Hari Dinas</small>
          <strong>${totalDays} hari</strong>
          <small style="margin-top:2px;">Akumulasi durasi perjalanan</small>
        </div>
        <div class="quota-box q-teal">
          <small>Total Biaya Dinas (Disetujui / Selesai)</small>
          <strong style="font-size:19px;">${formatRupiah(approvedTotal)}</strong>
          <small style="margin-top:2px;">Travel Allowance + Biaya Lainnya</small>
        </div>
        <div class="quota-box q-forest">
          <small>Acuan Level / Grade Karyawan</small>
          <strong style="font-size:15px;line-height:1.3;display:block;margin-top:4px;">${esc(currentGrade)}</strong>
          <small style="margin-top:3px;">Dasar tarif otomatis per Tujuan</small>
        </div>
      </div>

      <div class="subtabs-bar" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="subtab-btn ${state.profileSubTab6 === 'trips' ? 'active' : ''}" data-sub6="trips">Perjalanan Dinas &amp; Allowance (${tripList.length})</button>
          <button type="button" class="subtab-btn ${state.profileSubTab6 === 'letters' ? 'active' : ''}" data-sub6="letters">Surat Tugas (${letterList.length})</button>
        </div>
        <button type="button" class="btn btn-outline btn-xs" id="btn-quick-surat-tugas">📄 + Form Surat Tugas</button>
      </div>

      ${subBody}
    `;
  }

  function bindProfileTabInteractions(emp) {
    const editDocs = $('#btn-edit-docs-shortcut');
    if (editDocs) editDocs.addEventListener('click', () => openEmployeeFormModal(emp, 'personal'));

    const editCareer = $('#btn-edit-career-shortcut');
    if (editCareer) editCareer.addEventListener('click', () => openEmployeeFormModal(emp, 'employment'));

    const editComp = $('#btn-edit-comp-admin');
    if (editComp) editComp.addEventListener('click', () => openEmployeeFormModal(emp, 'compensation'));

    // Modul 03: Sub-tabs & Slip Gaji
    $$('[data-sub3]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.profileSubTab3 = btn.getAttribute('data-sub3');
        renderEmployeeProfile(emp);
        hydrateLazyImages();
      });
    });

    const addPs = $('#btn-add-payslip');
    if (addPs) addPs.addEventListener('click', () => openPayslipFormModal(emp, null));

    const quickPs = $('#btn-quick-payslip');
    if (quickPs) quickPs.addEventListener('click', () => openPayslipFormModal(emp, null));

    const expPs = $('#btn-export-ps-csv');
    if (expPs) expPs.addEventListener('click', () => exportPayslipsCsv(emp));

    $$('.btn-edit-ps').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = (state.data.payslips || []).find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openPayslipFormModal(emp, rec);
      });
    });

    $$('.btn-print-ps').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = (state.data.payslips || []).find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openPayslipPrintModal(emp, rec);
      });
    });

    $$('[data-sub4]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.profileSubTab4 = btn.getAttribute('data-sub4');
        renderEmployeeProfile(emp);
        hydrateLazyImages();
      });
    });

    $$('[data-sub5]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.profileSubTab5 = btn.getAttribute('data-sub5');
        renderEmployeeProfile(emp);
        hydrateLazyImages();
      });
    });

    const addAtt = $('#btn-add-attendance');
    if (addAtt) addAtt.addEventListener('click', () => openAttendanceFormModal(emp, null));

    const addLeave = $('#btn-add-leave');
    if (addLeave) addLeave.addEventListener('click', () => openLeaveFormModal(emp, null));

    const addOt = $('#btn-add-overtime');
    if (addOt) addOt.addEventListener('click', () => openOvertimeFormModal(emp, null));

    const addPerf = $('#btn-add-performance');
    if (addPerf) addPerf.addEventListener('click', () => openPerformanceFormModal(emp, null));

    const addDev = $('#btn-add-development');
    if (addDev) addDev.addEventListener('click', () => openDevelopmentFormModal(emp, null));

    // Edit & Print buttons for all Sub-Modules (Modul 4 & Modul 5)
    $$('.btn-edit-att').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.attendance.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openAttendanceFormModal(emp, rec);
      });
    });
    $$('.btn-edit-leave').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.leaves.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openLeaveFormModal(emp, rec);
      });
    });
    $$('.btn-print-leave').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.leaves.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openLeavePrintModal(emp, rec);
      });
    });
    $$('.btn-edit-ot').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.overtimes.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openOvertimeFormModal(emp, rec);
      });
    });
    $$('.btn-print-ot').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.overtimes.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openOvertimePrintModal(emp, rec);
      });
    });
    $$('.btn-edit-perf').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.performance.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openPerformanceFormModal(emp, rec);
      });
    });
    $$('.btn-edit-dev').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = state.data.development.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openDevelopmentFormModal(emp, rec);
      });
    });

    // Bind tombol Download CSV Modul 4 & Modul 5
    const expAtt = $('#btn-export-att-csv');
    if (expAtt) expAtt.addEventListener('click', () => exportAttendanceCsv(emp));

    const expLeave = $('#btn-export-leave-csv');
    if (expLeave) expLeave.addEventListener('click', () => exportLeavesCsv(emp));

    const expOt = $('#btn-export-ot-csv');
    if (expOt) expOt.addEventListener('click', () => exportOvertimesCsv(emp));

    const expMod4All = $('#btn-export-mod4-all-csv');
    if (expMod4All) expMod4All.addEventListener('click', () => exportModule4AllCsv(emp));

    const expPerf = $('#btn-export-perf-csv');
    if (expPerf) expPerf.addEventListener('click', () => exportPerformanceCsv(emp));

    const expDev = $('#btn-export-dev-csv');
    if (expDev) expDev.addEventListener('click', () => exportDevelopmentCsv(emp));

    const expMod5All = $('#btn-export-mod5-all-csv');
    if (expMod5All) expMod5All.addEventListener('click', () => exportModule5AllCsv(emp));

    // Modul 6: Perjalanan Dinas & Surat Tugas
    $$('[data-sub6]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.profileSubTab6 = btn.getAttribute('data-sub6');
        renderEmployeeProfile(emp);
        hydrateLazyImages();
      });
    });

    const addBt = $('#btn-add-business-trip');
    if (addBt) addBt.addEventListener('click', () => openBusinessTripFormModal(emp, null));

    const expBt = $('#btn-export-bt-csv');
    if (expBt) expBt.addEventListener('click', () => exportBusinessTripsCsv(emp));

    const addSt = $('#btn-add-assignment-letter');
    if (addSt) addSt.addEventListener('click', () => openAssignmentLetterFormModal(emp, null));

    const quickSt = $('#btn-quick-surat-tugas');
    if (quickSt) quickSt.addEventListener('click', () => openAssignmentLetterFormModal(emp, null));

    $$('.btn-edit-bt').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const trip = (state.data.businessTrips || []).find(t => t.id === id);
        if (trip) openBusinessTripFormModal(emp, trip);
      });
    });

    $$('.btn-print-bt').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const trip = (state.data.businessTrips || []).find(t => t.id === id);
        if (trip) openBusinessTripPrintModal(emp, trip);
      });
    });

    $$('.btn-edit-st').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const st = (state.data.assignmentLetters || []).find(x => x.id === id);
        if (st) openAssignmentLetterFormModal(emp, st);
      });
    });

    $$('.btn-print-st').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const st = (state.data.assignmentLetters || []).find(x => x.id === id);
        if (st) openAssignmentLetterPrintModal(st);
      });
    });

    $$('.btn-del-sub').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Hapus catatan ini?')) return;
        const col = btn.getAttribute('data-col');
        const id = btn.getAttribute('data-id');
        setLoading(true, 'Menghapus catatan...');
        try {
          await window.HRStorage.deleteSubRecord(col, id);
          toast('Catatan berhasil dihapus.', 'success');
          await refreshAllData(true);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    });

    bindAttachmentPreviewButtons();
  }

  function bindAttachmentPreviewButtons() {
    $$('.btn-preview-attachment').forEach(btn => {
      btn.addEventListener('click', () => {
        try {
          const att = JSON.parse(btn.getAttribute('data-att'));
          openFilePreviewModal(att);
        } catch (e) {}
      });
    });
  }

  /* ==========================================================================
   * FORM TAMBAH / EDIT KARYAWAN (MODUL 1, 2, DAN 3 [ADMIN ONLY])
   * ========================================================================*/
  function createEmptyEmployee() {
    const nextNum = String(state.data.employees.length + 1).padStart(3, '0');
    return {
      id: '',
      driveFolderUrl: '',
      personal: {
        fullName: '', nik: '', npwp: '', birthPlace: '', birthDate: '',
        gender: 'Laki-laki', maritalStatus: 'Belum Menikah', religion: 'Islam',
        ktpAddress: '', domicileAddress: '', phone: '', personalEmail: '', workEmail: '',
        emergencyContactName: '', emergencyContactRelation: '', emergencyContactPhone: '',
        profilePhoto: null, kkPhoto: null, ktpPhoto: null, bpjsTkDoc: null
      },
      employment: {
        employeeCode: `EMP-${new Date().getFullYear()}-${nextNum}`,
        position: getMasterList('positions')[0] || '',
        department: getMasterList('departments')[0] || '',
        branch: getMasterList('branches')[0] || '',
        placement: isAdmin() ? 'Head Office' : 'Site',
        grade: getMasterList('grades')[1] || getMasterList('grades')[0] || '', directManager: '', joinDate: new Date().toISOString().slice(0, 10),
        employmentStatus: getMasterList('employmentStatuses')[0] || 'Tetap',
        activeStatus: getMasterList('activeStatuses')[0] || 'Aktif',
        probationStart: '', probationEnd: '',
        probationStatus: 'Sedang Probation', contractEndDate: '', resignDate: '', annualLeaveQuota: 12,
        careerHistory: []
      },
      compensation: {
        baseSalary: 0, fixedAllowance: 0, variableAllowance: 0, bonusCommission: 0,
        taxAllowance: 0, bpjsHealthAllowance: 0, bpjsEmploymentAllowance: 0,
        bankName: 'BCA', bankAccountNumber: '', bankAccountHolder: '',
        ptkpStatus: 'TK/0', bpjsHealthNumber: '', bpjsEmploymentNumber: '',
        salaryHistory: [], loans: []
      }
    };
  }

  function openEmployeeFormModal(existingEmp, initialTab = 'personal') {
    const isEdit = Boolean(existingEmp);
    const draft = existingEmp ? JSON.parse(JSON.stringify(existingEmp)) : createEmptyEmployee();
    if (!draft.compensation) {
      draft.compensation = {
        baseSalary: 0, fixedAllowance: 0, variableAllowance: 0, bonusCommission: 0,
        taxAllowance: 0, bpjsHealthAllowance: 0, bpjsEmploymentAllowance: 0,
        bankName: 'BCA', bankAccountNumber: '', bankAccountHolder: '',
        ptkpStatus: 'TK/0', bpjsHealthNumber: '', bpjsEmploymentNumber: '',
        salaryHistory: [], loans: []
      };
    }
    if (!draft.employment.placement) {
      draft.employment.placement = isHeadOfficeBranch(draft.employment.branch) ? 'Head Office' : 'Site';
    }
    const existingPlacement = existingEmp ? getEmployeePlacement(existingEmp) : '';
    const checkCanEditComp = () => {
      if (isAdmin()) return true;
      // Jika edit karyawan Head Office, Modul 03 tetap tersembunyi untuk HR Staff
      if (isEdit && existingPlacement !== 'Site') return false;
      return draft.employment.placement === 'Site';
    };
    let activeTab = (initialTab === 'compensation' && !checkCanEditComp()) ? 'personal' : initialTab;

    // Pending uploads for photos & documents
    const pendingUploads = {
      profilePhoto: draft.personal.profilePhoto || null,
      ktpPhoto: draft.personal.ktpPhoto || null,
      kkPhoto: draft.personal.kkPhoto || null,
      bpjsTkDoc: draft.personal.bpjsTkDoc || null
    };

    const renderFormBody = () => {
      const p = draft.personal;
      const em = draft.employment;
      const c = draft.compensation;
      const canEditComp = checkCanEditComp();
      if (activeTab === 'compensation' && !canEditComp) activeTab = 'employment';
      const compDis = canEditComp ? '' : 'disabled';

      return `
        <div class="tabs-bar" style="margin-top:-6px;">
          <button type="button" class="tab-btn ${activeTab === 'personal' ? 'active' : ''}" data-ef-tab="personal">1. Data Pribadi &amp; Dokumen</button>
          <button type="button" class="tab-btn ${activeTab === 'employment' ? 'active' : ''}" data-ef-tab="employment">2. Kepegawaian &amp; Organisasi</button>
          ${canEditComp ? `<button type="button" class="tab-btn ${activeTab === 'compensation' ? 'active' : ''}" data-ef-tab="compensation">3. Kompensasi, Pajak &amp; Tunjangan</button>` : ''}
        </div>

        <form id="employee-main-form">
          <!-- TAB 1: DATA PRIBADI & IDENTITAS -->
          <div class="${activeTab === 'personal' ? '' : 'hidden'}" data-ef-pane="personal">
            <div class="form-section-title">Identitas Dasar</div>
            <div class="form-grid-3">
              <div class="form-group col-span-2">
                <label>Nama Lengkap <span class="req">*</span></label>
                <input type="text" name="fullName" value="${esc(p.fullName)}" required placeholder="Sesuai KTP" />
              </div>
              <div class="form-group">
                <label>Jenis Kelamin</label>
                <select name="gender">${renderSelectOptions(OPT.GENDERS, p.gender)}</select>
              </div>
              <div class="form-group">
                <label>NIK / KTP <span class="req">*</span></label>
                <input type="text" name="nik" value="${esc(p.nik)}" placeholder="16 digit NIK" />
              </div>
              <div class="form-group">
                <label>NPWP</label>
                <input type="text" name="npwp" value="${esc(p.npwp)}" placeholder="XX.XXX.XXX.X-XXX.XXX" />
              </div>
              <div class="form-group">
                <label>Agama</label>
                <select name="religion">${renderSelectOptions(OPT.RELIGIONS, p.religion)}</select>
              </div>
              <div class="form-group">
                <label>Tempat Lahir</label>
                <input type="text" name="birthPlace" value="${esc(p.birthPlace)}" placeholder="Kota kelahiran" />
              </div>
              <div class="form-group">
                <label>Tanggal Lahir</label>
                <input type="date" name="birthDate" value="${esc(p.birthDate)}" />
              </div>
              <div class="form-group">
                <label>Status Pernikahan</label>
                <select name="maritalStatus">${renderSelectOptions(OPT.MARITAL_STATUS, p.maritalStatus)}</select>
              </div>
            </div>

            <div class="form-section-title">Kontak &amp; Alamat</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>No. Telepon / WhatsApp</label>
                <input type="tel" name="phone" value="${esc(p.phone)}" placeholder="0812-xxxx-xxxx" />
              </div>
              <div class="form-group">
                <label>Email Kantor</label>
                <input type="email" name="workEmail" value="${esc(p.workEmail)}" placeholder="nama@perusahaan.id" />
              </div>
              <div class="form-group">
                <label>Email Pribadi</label>
                <input type="email" name="personalEmail" value="${esc(p.personalEmail)}" placeholder="nama@gmail.com" />
              </div>
              <div class="form-group col-span-3">
                <label>Alamat KTP</label>
                <textarea name="ktpAddress" rows="2" placeholder="Alamat lengkap sesuai KTP">${esc(p.ktpAddress)}</textarea>
              </div>
              <div class="form-group col-span-3">
                <label style="display:flex;justify-content:space-between;align-items:center;">
                  <span>Alamat Domisili Saat Ini</span>
                  <button type="button" class="link-btn" id="btn-copy-ktp-addr" style="font-size:12px;">Sama dengan Alamat KTP</button>
                </label>
                <textarea name="domicileAddress" rows="2" placeholder="Alamat tempat tinggal sekarang">${esc(p.domicileAddress)}</textarea>
              </div>
              <div class="form-group">
                <label>Nama Kontak Darurat</label>
                <input type="text" name="emergencyContactName" value="${esc(p.emergencyContactName)}" placeholder="Nama keluarga/kerabat" />
              </div>
              <div class="form-group">
                <label>Hubungan Kontak Darurat</label>
                <input type="text" name="emergencyContactRelation" value="${esc(p.emergencyContactRelation)}" placeholder="Suami / Istri / Orang Tua" />
              </div>
              <div class="form-group">
                <label>No. Telepon Kontak Darurat</label>
                <input type="tel" name="emergencyContactPhone" value="${esc(p.emergencyContactPhone)}" placeholder="08xx-xxxx-xxxx" />
              </div>
            </div>

            <div class="form-section-title">Dokumen &amp; Kependudukan (Terhubung ke Google Drive)</div>
            <div class="form-grid-2">
              ${buildFileUploaderField('profilePhoto', 'Foto Profil', 'image/*', pendingUploads.profilePhoto)}
              ${buildFileUploaderField('ktpPhoto', 'Foto KTP', 'image/*,.pdf', pendingUploads.ktpPhoto)}
              ${buildFileUploaderField('kkPhoto', 'Foto Kartu Keluarga (KK)', 'image/*,.pdf', pendingUploads.kkPhoto)}
              ${buildFileUploaderField('bpjsTkDoc', 'Dokumen BPJS Ketenagakerjaan', 'image/*,.pdf', pendingUploads.bpjsTkDoc)}
            </div>
          </div>

          <!-- TAB 2: KEPEGAWAIAN & STRUKTUR ORGANISASI -->
          <div class="${activeTab === 'employment' ? '' : 'hidden'}" data-ef-pane="employment">
            <div class="form-section-title">Status &amp; Jabatan</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>NIP <span class="req">*</span></label>
                <input type="text" name="employeeCode" value="${esc(em.employeeCode)}" required placeholder="EMP-2026-001" />
              </div>
              <div class="form-group">
                <label>Jabatan / Posisi <span class="req">*</span></label>
                <select name="position" required>${renderSelectOptionsWithCurrent(getMasterList('positions'), em.position, '-- Pilih Jabatan / Posisi --')}</select>
              </div>
              <div class="form-group">
                <label>Departemen / Divisi</label>
                <select name="department">${renderSelectOptionsWithCurrent(getMasterList('departments'), em.department)}</select>
              </div>
              <div class="form-group">
                <label>Perusahaan / Site</label>
                <select name="branch">${renderSelectOptionsWithCurrent(getMasterList('branches'), em.branch)}</select>
              </div>
              <div class="form-group">
                <label>Penempatan Karyawan <span class="req">*</span></label>
                <select name="placement" required>${renderSelectOptions(OPT.PLACEMENTS || ['Head Office', 'Site'], em.placement || 'Head Office')}</select>
              </div>
              <div class="form-group">
                <label>Level / Grade</label>
                <select name="grade">${renderSelectOptionsWithCurrent(getMasterList('grades'), em.grade)}</select>
              </div>
              <div class="form-group">
                <label>Atasan Langsung</label>
                <select name="directManager">${renderManagerOptions(em.directManager, draft.id)}</select>
              </div>
            </div>

            <div class="form-section-title">Masa Kerja, Probation &amp; Kontrak</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>Tanggal Masuk</label>
                <input type="date" name="joinDate" value="${esc(em.joinDate)}" />
              </div>
              <div class="form-group">
                <label>Status Kerja</label>
                <select name="employmentStatus">${renderSelectOptionsWithCurrent(getMasterList('employmentStatuses'), em.employmentStatus)}</select>
              </div>
              <div class="form-group">
                <label>Status Karyawan</label>
                <select name="activeStatus" id="ef-active-status">${renderSelectOptionsWithCurrent(getMasterList('activeStatuses'), resolveActiveStatusFromResign(em.resignDate, em.activeStatus))}</select>
                <small id="ef-resign-status-hint" style="display:block;font-size:11.5px;color:#64748b;margin-top:4px;">
                  ${em.resignDate
                    ? (em.resignDate <= getTodayIso()
                        ? 'Otomatis Non-Aktif karena Tanggal Keluar / Resign sudah tiba/lewat.'
                        : `Masih Aktif hingga ${formatDate(em.resignDate)}, lalu otomatis Non-Aktif.`)
                    : 'Otomatis menyesuaikan jika Tanggal Keluar / Resign diisi.'}
                </small>
              </div>
              <div class="form-group">
                <label>Kuota Cuti Tahunan (Hari)</label>
                <input type="number" name="annualLeaveQuota" min="0" max="60" value="${esc(em.annualLeaveQuota !== undefined ? em.annualLeaveQuota : 12)}" />
              </div>
              <div class="form-group">
                <label>Status Masa Percobaan (Probation)</label>
                <select name="probationStatus">
                  ${renderSelectOptions(['Sedang Probation', 'Lulus Probation', 'Tidak Berlaku'], em.probationStatus || 'Sedang Probation')}
                </select>
              </div>
              <div class="form-group">
                <label>Mulai Probation</label>
                <input type="date" name="probationStart" value="${esc(em.probationStart)}" />
              </div>
              <div class="form-group">
                <label>Selesai Probation</label>
                <input type="date" name="probationEnd" value="${esc(em.probationEnd)}" />
              </div>
              <div class="form-group">
                <label>Tanggal Perpanjangan / Akhir Kontrak</label>
                <input type="date" name="contractEndDate" value="${esc(em.contractEndDate)}" />
              </div>
              <div class="form-group">
                <label>Tanggal Keluar / Resign</label>
                <input type="date" name="resignDate" id="ef-resign-date" value="${esc(em.resignDate || '')}" />
              </div>
            </div>

            <div class="form-section-title">
              <span>Riwayat Mutasi, Promosi, atau Demosi</span>
              <button type="button" class="btn btn-outline btn-xs" id="btn-add-career-row">+ Tambah Riwayat</button>
            </div>
            <div id="career-history-container">
              ${(em.careerHistory || []).map((row, i) => buildCareerHistoryRow(row, i)).join('') || '<p style="color:#64748b;font-size:13px;">Belum ada riwayat mutasi/promosi/demosi. Klik "+ Tambah Riwayat" bila diperlukan.</p>'}
            </div>
          </div>

          ${canEditComp ? `
          <!-- TAB 3: KOMPENSASI, PAJAK & TUNJANGAN (KHUSUS ADMIN) -->
          <div class="${activeTab === 'compensation' ? '' : 'hidden'}" data-ef-pane="compensation">
            ${!canEditComp ? `
              <div class="admin-lock-banner">
                <span style="font-size:20px;">🔒</span>
                <div>
                  <strong>Terkunci — Khusus Admin:</strong> Akun HR Staff tidak diperbolehkan mengisi atau mengubah Data Kompensasi, Pajak &amp; Tunjangan. Silakan simpan Tab 1 &amp; Tab 2, lalu minta Admin melengkapi bagian ini.
                </div>
              </div>
            ` : ''}

            <div class="form-section-title">Gaji &amp; Tunjangan (Rp)</div>
            <div class="form-grid-2">
              <div class="form-group">
                <label>Gaji Pokok (Rp)</label>
                <input type="number" name="baseSalary" min="0" step="1" value="${esc(c.baseSalary || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Tunjangan Tetap (Rp)</label>
                <input type="number" name="fixedAllowance" min="0" step="1" value="${esc(c.fixedAllowance || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Tunjangan Tidak Tetap (Rp)</label>
                <input type="number" name="variableAllowance" min="0" step="1" value="${esc(c.variableAllowance || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Bonus / Komisi (Rp)</label>
                <input type="number" name="bonusCommission" min="0" step="1" value="${esc(c.bonusCommission || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Tunjangan Pajak (Rp)</label>
                <input type="number" name="taxAllowance" min="0" step="1" value="${esc(c.taxAllowance || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Tunjangan BPJS Kesehatan (Rp)</label>
                <input type="number" name="bpjsHealthAllowance" min="0" step="1" value="${esc(c.bpjsHealthAllowance || 0)}" ${compDis} />
              </div>
              <div class="form-group">
                <label>Tunjangan BPJS Ketenagakerjaan (Rp)</label>
                <input type="number" name="bpjsEmploymentAllowance" min="0" step="1" value="${esc(c.bpjsEmploymentAllowance || 0)}" ${compDis} />
              </div>
            </div>

            <div class="form-section-title">Rekening Penggajian &amp; Kepatuhan (PTKP &amp; BPJS)</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>Nama Bank</label>
                <select name="bankName" ${compDis}>${renderSelectOptions(OPT.BANKS, c.bankName)}</select>
              </div>
              <div class="form-group">
                <label>Nomor Rekening Penggajian</label>
                <input type="text" name="bankAccountNumber" value="${esc(c.bankAccountNumber)}" ${compDis} placeholder="Nomor rekening" />
              </div>
              <div class="form-group">
                <label>Nama Pemilik Rekening</label>
                <input type="text" name="bankAccountHolder" value="${esc(c.bankAccountHolder)}" ${compDis} placeholder="Sesuai buku tabungan" />
              </div>
              <div class="form-group">
                <label>Status PTKP</label>
                <select name="ptkpStatus" ${compDis}>${renderSelectOptions(OPT.PTKP_STATUS, c.ptkpStatus || 'TK/0')}</select>
              </div>
              <div class="form-group">
                <label>No. BPJS Kesehatan</label>
                <input type="text" name="bpjsHealthNumber" value="${esc(c.bpjsHealthNumber)}" ${compDis} placeholder="13 digit nomor kartu" />
              </div>
              <div class="form-group">
                <label>No. BPJS Ketenagakerjaan</label>
                <input type="text" name="bpjsEmploymentNumber" value="${esc(c.bpjsEmploymentNumber)}" ${compDis} placeholder="Nomor KPJ" />
              </div>
            </div>

            <div class="form-section-title">
              <span>Riwayat Kenaikan Gaji</span>
              ${canEditComp ? `<button type="button" class="btn btn-outline btn-xs" id="btn-add-salary-row">+ Tambah Riwayat Gaji</button>` : ''}
            </div>
            <div id="salary-history-container">
              ${(c.salaryHistory || []).map((row, i) => buildSalaryHistoryRow(row, i, compDis)).join('') || '<p style="color:#64748b;font-size:13px;">Belum ada riwayat kenaikan gaji.</p>'}
            </div>

            <div class="form-section-title">
              <span>Potongan Pinjaman atau Kasbon</span>
              ${canEditComp ? `<button type="button" class="btn btn-outline btn-xs" id="btn-add-loan-row">+ Tambah Pinjaman / Kasbon</button>` : ''}
            </div>
            <div id="loans-container">
              ${(c.loans || []).map((row, i) => buildLoanRow(row, i, compDis)).join('') || '<p style="color:#64748b;font-size:13px;">Tidak ada pinjaman atau kasbon.</p>'}
            </div>
          </div>
          ` : ''}
        </form>
      `;
    };

    const syncFormToDraft = () => {
      const form = $('#employee-main-form');
      if (!form) return;
      const fd = new FormData(form);
      draft.personal.fullName = fd.get('fullName') || '';
      draft.personal.nik = fd.get('nik') || '';
      draft.personal.npwp = fd.get('npwp') || '';
      draft.personal.birthPlace = fd.get('birthPlace') || '';
      draft.personal.birthDate = fd.get('birthDate') || '';
      draft.personal.gender = fd.get('gender') || 'Laki-laki';
      draft.personal.maritalStatus = fd.get('maritalStatus') || 'Belum Menikah';
      draft.personal.religion = fd.get('religion') || 'Islam';
      draft.personal.phone = fd.get('phone') || '';
      draft.personal.workEmail = fd.get('workEmail') || '';
      draft.personal.personalEmail = fd.get('personalEmail') || '';
      draft.personal.ktpAddress = fd.get('ktpAddress') || '';
      draft.personal.domicileAddress = fd.get('domicileAddress') || '';
      draft.personal.emergencyContactName = fd.get('emergencyContactName') || '';
      draft.personal.emergencyContactRelation = fd.get('emergencyContactRelation') || '';
      draft.personal.emergencyContactPhone = fd.get('emergencyContactPhone') || '';
      draft.personal.profilePhoto = pendingUploads.profilePhoto;
      draft.personal.ktpPhoto = pendingUploads.ktpPhoto;
      draft.personal.kkPhoto = pendingUploads.kkPhoto;
      draft.personal.bpjsTkDoc = pendingUploads.bpjsTkDoc;

      draft.employment.employeeCode = fd.get('employeeCode') || '';
      draft.employment.position = fd.get('position') || '';
      draft.employment.department = fd.get('department') || '';
      draft.employment.branch = fd.get('branch') || '';
      draft.employment.placement = fd.get('placement') || 'Head Office';
      draft.employment.grade = fd.get('grade') || '';
      draft.employment.directManager = fd.get('directManager') || '';
      draft.employment.joinDate = fd.get('joinDate') || '';
      draft.employment.employmentStatus = fd.get('employmentStatus') || 'Tetap';
      draft.employment.resignDate = fd.get('resignDate') || '';
      draft.employment.activeStatus = resolveActiveStatusFromResign(draft.employment.resignDate, fd.get('activeStatus') || 'Aktif');
      draft.employment.annualLeaveQuota = Number(fd.get('annualLeaveQuota') || 0);
      draft.employment.probationStatus = fd.get('probationStatus') || '';
      draft.employment.probationStart = fd.get('probationStart') || '';
      draft.employment.probationEnd = fd.get('probationEnd') || '';
      draft.employment.contractEndDate = fd.get('contractEndDate') || '';

      // Read dynamic career rows
      draft.employment.careerHistory = $$('.career-row-item').map(el => ({
        id: el.getAttribute('data-row-id') || ('ch_' + Date.now()),
        date: $('[data-f="date"]', el).value,
        type: $('[data-f="type"]', el).value,
        fromRole: $('[data-f="fromRole"]', el).value,
        toRole: $('[data-f="toRole"]', el).value,
        notes: $('[data-f="notes"]', el).value,
        attachment: el._attachment || null
      }));

      if (checkCanEditComp() && fd.has('baseSalary')) {
        draft.compensation.baseSalary = Number(fd.get('baseSalary') || 0);
        draft.compensation.fixedAllowance = Number(fd.get('fixedAllowance') || 0);
        draft.compensation.variableAllowance = Number(fd.get('variableAllowance') || 0);
        draft.compensation.bonusCommission = Number(fd.get('bonusCommission') || 0);
        draft.compensation.taxAllowance = Number(fd.get('taxAllowance') || 0);
        draft.compensation.bpjsHealthAllowance = Number(fd.get('bpjsHealthAllowance') || 0);
        draft.compensation.bpjsEmploymentAllowance = Number(fd.get('bpjsEmploymentAllowance') || 0);
        draft.compensation.bankName = fd.get('bankName') || '';
        draft.compensation.bankAccountNumber = fd.get('bankAccountNumber') || '';
        draft.compensation.bankAccountHolder = fd.get('bankAccountHolder') || '';
        draft.compensation.ptkpStatus = fd.get('ptkpStatus') || 'TK/0';
        draft.compensation.bpjsHealthNumber = fd.get('bpjsHealthNumber') || '';
        draft.compensation.bpjsEmploymentNumber = fd.get('bpjsEmploymentNumber') || '';

        draft.compensation.salaryHistory = $$('.salary-row-item').map(el => ({
          id: el.getAttribute('data-row-id') || ('sh_' + Date.now()),
          date: $('[data-f="date"]', el).value,
          previousSalary: Number($('[data-f="previousSalary"]', el).value || 0),
          newSalary: Number($('[data-f="newSalary"]', el).value || 0),
          notes: $('[data-f="notes"]', el).value
        }));

        draft.compensation.loans = $$('.loan-row-item').map(el => ({
          id: el.getAttribute('data-row-id') || ('ln_' + Date.now()),
          type: $('[data-f="type"]', el).value,
          totalAmount: Number($('[data-f="totalAmount"]', el).value || 0),
          monthlyDeduction: Number($('[data-f="monthlyDeduction"]', el).value || 0),
          remainingAmount: Number($('[data-f="remainingAmount"]', el).value || 0),
          status: $('[data-f="status"]', el).value,
          notes: $('[data-f="notes"]', el).value
        }));
      }
    };

    const mountModal = () => {
      openModal({
        title: isEdit ? `Edit Data Karyawan — ${draft.personal.fullName}` : 'Tambah Karyawan Baru',
        subtitle: 'Data Kehadiran/Cuti/Lembur (Modul 4) dan Kinerja/Pelatihan (Modul 5) dapat ditambahkan di halaman Profil Karyawan.',
        bodyHtml: renderFormBody(),
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-close-modal>Batal</button>
          <button type="button" class="btn btn-primary" id="btn-save-employee-modal">${isEdit ? 'Simpan Perubahan' : 'Simpan Karyawan Baru'}</button>
        `,
        size: 'modal-xl'
      });

      // Attach existing attachments onto career row DOM elements
      $$('.career-row-item').forEach((el, idx) => {
        el._attachment = (draft.employment.careerHistory[idx] && draft.employment.careerHistory[idx].attachment) || null;
      });

      // Switch inner tabs
      $$('[data-ef-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncFormToDraft();
          activeTab = btn.getAttribute('data-ef-tab');
          mountModal();
        });
      });

      // Jika HR Staff mengubah Penempatan Karyawan (Head Office <-> Site), tampilkan/sembunyikan Tab 3 real-time
      const placeSel = $('[name="placement"]');
      if (placeSel && !isAdmin()) {
        placeSel.addEventListener('change', () => {
          syncFormToDraft();
          mountModal();
        });
      }

      // Copy KTP address
      const copyAddr = $('#btn-copy-ktp-addr');
      if (copyAddr) {
        copyAddr.addEventListener('click', () => {
          const ktp = $('[name="ktpAddress"]').value;
          $('[name="domicileAddress"]').value = ktp;
        });
      }

      // Sinkronisasi otomatis Status Karyawan (Aktif / Non-Aktif) saat Tanggal Keluar / Resign berubah
      const resignInp = $('#ef-resign-date');
      const statusSel = $('#ef-active-status');
      const statusHint = $('#ef-resign-status-hint');
      if (resignInp && statusSel) {
        const updateStatusFromResign = () => {
          const rd = resignInp.value.trim();
          const today = getTodayIso();
          if (rd) {
            const autoStatus = rd <= today ? 'Non-Aktif' : 'Aktif';
            if (Array.from(statusSel.options).some(o => o.value === autoStatus)) {
              statusSel.value = autoStatus;
            }
            if (statusHint) {
              statusHint.textContent = rd <= today
                ? 'Otomatis Non-Aktif karena Tanggal Keluar / Resign sudah tiba/lewat.'
                : `Masih Aktif hingga ${formatDate(rd)}, lalu otomatis Non-Aktif.`;
              statusHint.style.color = rd <= today ? '#c93434' : '#c87a10';
            }
          } else {
            if (Array.from(statusSel.options).some(o => o.value === 'Aktif')) {
              statusSel.value = 'Aktif';
            }
            if (statusHint) {
              statusHint.textContent = 'Tanggal Keluar dikosongkan — status kembali Aktif.';
              statusHint.style.color = '#4f813c';
            }
          }
        };
        resignInp.addEventListener('change', updateStatusFromResign);
        resignInp.addEventListener('input', updateStatusFromResign);
      }

      // Bind doc file uploaders (Foto Profil, KTP, KK, BPJS Ketenagakerjaan)
      ['profilePhoto', 'ktpPhoto', 'kkPhoto', 'bpjsTkDoc'].forEach(field => {
        const inp = $(`#upload-${field}`);
        if (inp) {
          inp.addEventListener('change', async () => {
            const file = inp.files[0];
            if (!file) return;
            syncFormToDraft();
            setLoading(true, `Mengunggah ${file.name} ke ${window.HRStorage.isOnlineMode() ? 'Google Drive' : 'penyimpanan lokal'}...`);
            try {
              const res = await window.HRStorage.uploadFile(file, {
                employeeId: draft.id || 'new',
                employeeCode: draft.employment.employeeCode || 'EMP',
                employeeName: draft.personal.fullName || 'Karyawan Baru',
                category: '01_Identitas_Dokumen'
              });
              pendingUploads[field] = res.file;
              if (res.employeeFolderUrl) draft.driveFolderUrl = res.employeeFolderUrl;
              toast(`${file.name} berhasil diunggah!`, 'success');
              mountModal();
            } catch (err) {
              toast(err.message, 'error');
            } finally {
              setLoading(false);
            }
          });
        }
        const rem = $(`#remove-${field}`);
        if (rem) {
          rem.addEventListener('click', () => {
            syncFormToDraft();
            pendingUploads[field] = null;
            mountModal();
          });
        }
      });

      // Bind dynamic career rows
      const addCareerBtn = $('#btn-add-career-row');
      if (addCareerBtn) {
        addCareerBtn.addEventListener('click', () => {
          syncFormToDraft();
          draft.employment.careerHistory.push({
            id: 'ch_' + Date.now(),
            date: new Date().toISOString().slice(0, 10),
            type: 'Promosi',
            fromRole: '',
            toRole: '',
            notes: '',
            attachment: null
          });
          mountModal();
        });
      }
      $$('.btn-remove-career').forEach(btn => {
        btn.addEventListener('click', () => {
          syncFormToDraft();
          const idx = Number(btn.getAttribute('data-idx'));
          draft.employment.careerHistory.splice(idx, 1);
          mountModal();
        });
      });
      $$('.career-sk-upload').forEach(inp => {
        inp.addEventListener('change', async () => {
          const file = inp.files[0];
          if (!file) return;
          syncFormToDraft();
          const idx = Number(inp.getAttribute('data-idx'));
          setLoading(true, 'Mengunggah SK...');
          try {
            const res = await window.HRStorage.uploadFile(file, {
              employeeId: draft.id || 'new',
              employeeCode: draft.employment.employeeCode || 'EMP',
              employeeName: draft.personal.fullName || 'Karyawan',
              category: '02_Kepegawaian_SK'
            });
            draft.employment.careerHistory[idx].attachment = res.file;
            toast('Dokumen SK berhasil diunggah.', 'success');
            mountModal();
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            setLoading(false);
          }
        });
      });

      // Bind dynamic salary history & loan rows (Admin only)
      const addSalBtn = $('#btn-add-salary-row');
      if (addSalBtn) {
        addSalBtn.addEventListener('click', () => {
          syncFormToDraft();
          draft.compensation.salaryHistory.push({
            id: 'sh_' + Date.now(),
            date: new Date().toISOString().slice(0, 10),
            previousSalary: draft.compensation.baseSalary || 0,
            newSalary: 0,
            notes: ''
          });
          mountModal();
        });
      }
      $$('.btn-remove-salary').forEach(btn => {
        btn.addEventListener('click', () => {
          syncFormToDraft();
          draft.compensation.salaryHistory.splice(Number(btn.getAttribute('data-idx')), 1);
          mountModal();
        });
      });

      const addLoanBtn = $('#btn-add-loan-row');
      if (addLoanBtn) {
        addLoanBtn.addEventListener('click', () => {
          syncFormToDraft();
          draft.compensation.loans.push({
            id: 'ln_' + Date.now(),
            type: 'Kasbon',
            totalAmount: 0,
            monthlyDeduction: 0,
            remainingAmount: 0,
            status: 'Berjalan',
            notes: ''
          });
          mountModal();
        });
      }
      $$('.btn-remove-loan').forEach(btn => {
        btn.addEventListener('click', () => {
          syncFormToDraft();
          draft.compensation.loans.splice(Number(btn.getAttribute('data-idx')), 1);
          mountModal();
        });
      });

      // Save employee button
      $('#btn-save-employee-modal').addEventListener('click', async () => {
        syncFormToDraft();
        if (!draft.personal.fullName.trim()) {
          activeTab = 'personal';
          mountModal();
          toast('Nama lengkap karyawan wajib diisi.', 'error');
          return;
        }
        if (!draft.employment.employeeCode.trim() || !draft.employment.position.trim()) {
          activeTab = 'employment';
          mountModal();
          toast('NIP dan Jabatan wajib diisi.', 'error');
          return;
        }

        setLoading(true, 'Menyimpan data karyawan...');
        try {
          const saved = await window.HRStorage.saveEmployee(draft);
          closeModal();
          toast(isEdit ? 'Data karyawan berhasil diperbarui.' : 'Karyawan baru berhasil ditambahkan!', 'success');
          await refreshAllData(true);
          navigate('profile', { employeeId: saved.id, profileTab: isEdit ? state.profileTab : 'personal' });
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });

      hydrateLazyImages();
    };

    mountModal();
  }

  function buildFileUploaderField(fieldKey, label, accept, fileObj) {
    const isImg = fileObj && String(fileObj.mimeType || '').startsWith('image/');
    return `
      <div class="upload-box">
        <div class="upload-row">
          <strong style="font-size:13px;">${esc(label)}</strong>
          <label class="btn btn-outline btn-xs" style="margin:0;cursor:pointer;">
            Pilih File
            <input type="file" id="upload-${fieldKey}" accept="${accept}" style="display:none;" />
          </label>
        </div>
        ${fileObj ? `
          <div class="upload-file-preview">
            ${isImg ? `<img data-file-id="${esc(fileObj.id || '')}" data-preview-url="${esc(fileObj.previewUrl || '')}" alt="${esc(label)}" />` : '<span>📄</span>'}
            <div style="flex:1;min-width:0;">
              <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(fileObj.fileName)}</div>
              <div style="font-size:11px;color:#64748b;">${fileObj.webViewLink ? 'Tersimpan di Google Drive' : 'Siap disimpan'}</div>
            </div>
            <button type="button" class="btn btn-danger-soft btn-xs" id="remove-${fieldKey}">&times;</button>
          </div>
        ` : `<div style="font-size:11.5px;color:#64748b;margin-top:8px;">Format: JPG, PNG, PDF (maks. 10 MB)</div>`}
      </div>
    `;
  }

  function buildCareerHistoryRow(row, idx) {
    return `
      <div class="dynamic-list-item career-row-item" data-row-id="${esc(row.id || '')}">
        <div class="dynamic-list-header">
          <strong style="font-size:13px;">Riwayat #${idx + 1}</strong>
          <button type="button" class="btn btn-danger-soft btn-xs btn-remove-career" data-idx="${idx}">Hapus</button>
        </div>
        <div class="form-grid-3">
          <div class="form-group">
            <label>Tanggal Efektif</label>
            <input type="date" data-f="date" value="${esc(row.date)}" />
          </div>
          <div class="form-group">
            <label>Jenis Perubahan</label>
            <select data-f="type">${renderSelectOptions(OPT.CAREER_CHANGE_TYPES, row.type)}</select>
          </div>
          <div class="form-group">
            <label>Dokumen SK (Google Drive)</label>
            <div style="display:flex;align-items:center;gap:8px;">
              <label class="btn btn-outline btn-xs" style="margin:0;cursor:pointer;">
                ${row.attachment ? 'Ganti SK' : 'Upload SK'}
                <input type="file" class="career-sk-upload" data-idx="${idx}" accept="image/*,.pdf,.doc,.docx" style="display:none;" />
              </label>
              <span style="font-size:11.5px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${row.attachment ? esc(row.attachment.fileName) : 'Belum ada file'}</span>
            </div>
          </div>
          <div class="form-group">
            <label>Jabatan / Divisi Sebelumnya</label>
            <select data-f="fromRole">${renderRoleOrDivisionOptions(row.fromRole, '-- Pilih Jabatan / Divisi Sebelumnya --')}</select>
          </div>
          <div class="form-group">
            <label>Jabatan / Divisi Baru</label>
            <select data-f="toRole">${renderRoleOrDivisionOptions(row.toRole, '-- Pilih Jabatan / Divisi Baru --')}</select>
          </div>
          <div class="form-group">
            <label>Keterangan</label>
            <input type="text" data-f="notes" value="${esc(row.notes)}" placeholder="Catatan SK" />
          </div>
        </div>
      </div>
    `;
  }

  function buildSalaryHistoryRow(row, idx, compDis) {
    return `
      <div class="dynamic-list-item salary-row-item" data-row-id="${esc(row.id || '')}">
        <div class="dynamic-list-header">
          <strong style="font-size:13px;">Kenaikan Gaji #${idx + 1}</strong>
          ${!compDis ? `<button type="button" class="btn btn-danger-soft btn-xs btn-remove-salary" data-idx="${idx}">Hapus</button>` : ''}
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label>Tanggal Efektif</label><input type="date" data-f="date" value="${esc(row.date)}" ${compDis} /></div>
          <div class="form-group"><label>Gaji Lama (Rp)</label><input type="number" data-f="previousSalary" value="${esc(row.previousSalary || 0)}" ${compDis} /></div>
          <div class="form-group"><label>Gaji Baru (Rp)</label><input type="number" data-f="newSalary" value="${esc(row.newSalary || 0)}" ${compDis} /></div>
          <div class="form-group col-span-3"><label>Keterangan</label><input type="text" data-f="notes" value="${esc(row.notes)}" ${compDis} placeholder="Alasan penyesuaian gaji" /></div>
        </div>
      </div>
    `;
  }

  function buildLoanRow(row, idx, compDis) {
    return `
      <div class="dynamic-list-item loan-row-item" data-row-id="${esc(row.id || '')}">
        <div class="dynamic-list-header">
          <strong style="font-size:13px;">Pinjaman / Kasbon #${idx + 1}</strong>
          ${!compDis ? `<button type="button" class="btn btn-danger-soft btn-xs btn-remove-loan" data-idx="${idx}">Hapus</button>` : ''}
        </div>
        <div class="form-grid-3">
          <div class="form-group">
            <label>Jenis</label>
            <select data-f="type" ${compDis}>${renderSelectOptions(['Kasbon', 'Pinjaman Karyawan', 'Potongan Lainnya'], row.type)}</select>
          </div>
          <div class="form-group"><label>Total Pinjaman (Rp)</label><input type="number" data-f="totalAmount" value="${esc(row.totalAmount || 0)}" ${compDis} /></div>
          <div class="form-group"><label>Potongan / Bulan (Rp)</label><input type="number" data-f="monthlyDeduction" value="${esc(row.monthlyDeduction || 0)}" ${compDis} /></div>
          <div class="form-group"><label>Sisa Pinjaman (Rp)</label><input type="number" data-f="remainingAmount" value="${esc(row.remainingAmount || 0)}" ${compDis} /></div>
          <div class="form-group">
            <label>Status</label>
            <select data-f="status" ${compDis}>${renderSelectOptions(['Berjalan', 'Lunas'], row.status)}</select>
          </div>
          <div class="form-group"><label>Catatan</label><input type="text" data-f="notes" value="${esc(row.notes)}" ${compDis} /></div>
        </div>
      </div>
    `;
  }

  /* ==========================================================================
   * FORM TERPISAH MODUL 4: KEHADIRAN, CUTI, LEMBUR (CREATE & EDIT + UPLOAD FILE + PRINT A4)
   * ========================================================================*/
  function mountAttachmentEditor(containerId, initialAttachment) {
    let current = initialAttachment || null;
    const render = () => {
      const el = $(containerId);
      if (!el) return;
      if (!current) {
        el.innerHTML = '';
        return;
      }
      el.innerHTML = `
        <div class="upload-file-preview" style="margin-top:0;margin-bottom:8px;">
          <span>📎</span>
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(current.fileName)}</strong>
            <small style="color:#64748b;">Lampiran saat ini — pilih file baru di bawah untuk mengganti</small>
          </div>
          <button type="button" class="btn btn-danger-soft btn-xs btn-clear-cur-att">Hapus File</button>
        </div>
      `;
      const btn = $('.btn-clear-cur-att', el);
      if (btn) btn.addEventListener('click', () => { current = null; render(); });
    };
    render();
    return () => current;
  }

  function openAttendanceFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Catatan Kehadiran & Shift' : 'Tambah Catatan Kehadiran & Shift',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName}`,
      bodyHtml: `
        <form id="sub-attendance-form">
          <div class="form-grid-2">
            <div class="form-group"><label>Tanggal <span class="req">*</span></label><input type="date" name="date" required value="${esc((existing && existing.date) || getTodayIso())}" /></div>
            <div class="form-group"><label>Jadwal Shift</label><select name="shift">${renderSelectOptionsWithCurrent(OPT.SHIFTS, (existing && existing.shift) || OPT.SHIFTS[0])}</select></div>
            <div class="form-group"><label>Jam Check-in</label><input type="time" name="checkIn" value="${esc((existing && existing.checkIn) || '08:30')}" /></div>
            <div class="form-group"><label>Jam Check-out</label><input type="time" name="checkOut" value="${esc((existing && existing.checkOut) || '17:30')}" /></div>
            <div class="form-group"><label>Status Kehadiran</label><select name="status">${renderSelectOptionsWithCurrent(OPT.ATTENDANCE_STATUS, (existing && existing.status) || 'Hadir')}</select></div>
            <div class="form-group"><label>Keterlambatan (Menit)</label><input type="number" name="lateMinutes" min="0" value="${esc((existing && existing.lateMinutes) || 0)}" /></div>
            <div class="form-group col-span-2"><label>Keterangan / Catatan</label><textarea name="notes" placeholder="Catatan absensi, surat tugas, atau alasan ketidakhadiran...">${esc((existing && existing.notes) || '')}</textarea></div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti File Lampiran (Google Drive — Opsional)</label>
              <div id="att-cur-file"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-att">${isEdit ? 'Simpan Perubahan' : 'Simpan Catatan'}</button>`
    });

    const getCurAttachment = mountAttachmentEditor('#att-cur-file', existing && existing.attachment);

    $('#btn-submit-att').addEventListener('click', async () => {
      const form = $('#sub-attendance-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui catatan kehadiran...' : 'Menyimpan catatan kehadiran...');
      try {
        let attachment = getCurAttachment();
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '04_Kehadiran_Cuti_Lembur'
          });
          attachment = up.file;
        }
        await window.HRStorage.saveSubRecord('attendance', {
          id: existing ? existing.id : undefined,
          employeeId: emp.id,
          date: fd.get('date'),
          shift: fd.get('shift'),
          checkIn: fd.get('checkIn'),
          checkOut: fd.get('checkOut'),
          status: fd.get('status'),
          lateMinutes: Number(fd.get('lateMinutes') || 0),
          notes: fd.get('notes'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Catatan kehadiran berhasil diperbarui.' : 'Catatan kehadiran berhasil ditambahkan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  function openLeaveFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    const today = getTodayIso();
    const leaveTypes = getMasterList('leaveTypes');
    openModal({
      title: isEdit ? 'Edit Cuti / Izin Karyawan' : 'Tambah Cuti / Izin Karyawan',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName}`,
      bodyHtml: `
        <form id="sub-leave-form">
          <div class="form-grid-2">
            <div class="form-group"><label>Jenis Cuti / Izin</label><select name="leaveType">${renderSelectOptionsWithCurrent(leaveTypes, (existing && existing.leaveType) || leaveTypes[0] || 'Cuti Tahunan')}</select></div>
            <div class="form-group"><label>Status Persetujuan</label><select name="status">${renderSelectOptions(OPT.APPROVAL_STATUS, (existing && existing.status) || 'Disetujui')}</select></div>
            <div class="form-group"><label>Tanggal Mulai <span class="req">*</span></label><input type="date" name="startDate" id="lv-start" required value="${esc((existing && existing.startDate) || today)}" /></div>
            <div class="form-group"><label>Tanggal Selesai <span class="req">*</span></label><input type="date" name="endDate" id="lv-end" required value="${esc((existing && existing.endDate) || today)}" /></div>
            <div class="form-group"><label>Jumlah Hari</label><input type="number" name="days" id="lv-days" min="0.5" step="0.5" value="${esc((existing && existing.days) || 1)}" required /></div>
            <div class="form-group"></div>
            <div class="form-group col-span-2"><label>Alasan / Keterangan</label><textarea name="reason" placeholder="Contoh: Cuti tahunan, sakit dengan surat dokter, cuti melahirkan...">${esc((existing && existing.reason) || '')}</textarea></div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti File Lampiran (Form Cuti / Surat Dokter ke Google Drive)</label>
              <div id="lv-cur-file"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-leave">${isEdit ? 'Simpan Perubahan' : 'Simpan Cuti / Izin'}</button>`
    });

    const getCurAttachment = mountAttachmentEditor('#lv-cur-file', existing && existing.attachment);

    const recalcDays = () => {
      const s = new Date($('#lv-start').value);
      const e = new Date($('#lv-end').value);
      if (!isNaN(s) && !isNaN(e) && e >= s) {
        $('#lv-days').value = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
      }
    };
    $('#lv-start').addEventListener('change', recalcDays);
    $('#lv-end').addEventListener('change', recalcDays);

    $('#btn-submit-leave').addEventListener('click', async () => {
      const form = $('#sub-leave-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui data cuti/izin...' : 'Menyimpan data cuti/izin...');
      try {
        let attachment = getCurAttachment();
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '04_Kehadiran_Cuti_Lembur'
          });
          attachment = up.file;
        }
        await window.HRStorage.saveSubRecord('leaves', {
          id: existing ? existing.id : undefined,
          employeeId: emp.id,
          leaveType: fd.get('leaveType'),
          startDate: fd.get('startDate'),
          endDate: fd.get('endDate'),
          days: Number(fd.get('days') || 1),
          status: fd.get('status'),
          reason: fd.get('reason'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Data cuti/izin berhasil diperbarui.' : 'Data cuti/izin berhasil ditambahkan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  function openOvertimeFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Pengajuan & Jam Lembur' : 'Tambah Pengajuan & Jam Lembur',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName}`,
      bodyHtml: `
        <form id="sub-ot-form">
          <div class="form-grid-2">
            <div class="form-group"><label>Tanggal Lembur <span class="req">*</span></label><input type="date" name="date" required value="${esc((existing && existing.date) || getTodayIso())}" /></div>
            <div class="form-group"><label>Status Persetujuan</label><select name="status">${renderSelectOptions(OPT.APPROVAL_STATUS, (existing && existing.status) || 'Disetujui')}</select></div>
            <div class="form-group"><label>Jam Mulai</label><input type="time" name="startTime" id="ot-start" value="${esc((existing && existing.startTime) || '18:00')}" required /></div>
            <div class="form-group"><label>Jam Selesai</label><input type="time" name="endTime" id="ot-end" value="${esc((existing && existing.endTime) || '20:00')}" required /></div>
            <div class="form-group"><label>Total Jam Lembur</label><input type="number" name="hours" id="ot-hours" min="0.5" step="0.5" value="${esc((existing && existing.hours) || 2)}" required /></div>
            <div class="form-group"></div>
            <div class="form-group col-span-2"><label>Deskripsi Pekerjaan Lembur</label><textarea name="taskDescription" placeholder="Uraian pekerjaan yang diselesaikan saat lembur...">${esc((existing && existing.taskDescription) || '')}</textarea></div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti Surat Perintah Lembur / Bukti (Google Drive)</label>
              <div id="ot-cur-file"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-ot">${isEdit ? 'Simpan Perubahan' : 'Simpan Lembur'}</button>`
    });

    const getCurAttachment = mountAttachmentEditor('#ot-cur-file', existing && existing.attachment);

    const recalcOt = () => {
      const [sh, sm] = ($('#ot-start').value || '00:00').split(':').map(Number);
      const [eh, em] = ($('#ot-end').value || '00:00').split(':').map(Number);
      let diffMin = (eh * 60 + em) - (sh * 60 + sm);
      if (diffMin < 0) diffMin += 24 * 60;
      $('#ot-hours').value = Math.round((diffMin / 60) * 10) / 10;
    };
    $('#ot-start').addEventListener('change', recalcOt);
    $('#ot-end').addEventListener('change', recalcOt);

    $('#btn-submit-ot').addEventListener('click', async () => {
      const form = $('#sub-ot-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui pengajuan lembur...' : 'Menyimpan pengajuan lembur...');
      try {
        let attachment = getCurAttachment();
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '04_Kehadiran_Cuti_Lembur'
          });
          attachment = up.file;
        }
        await window.HRStorage.saveSubRecord('overtimes', {
          id: existing ? existing.id : undefined,
          employeeId: emp.id,
          date: fd.get('date'),
          startTime: fd.get('startTime'),
          endTime: fd.get('endTime'),
          hours: Number(fd.get('hours') || 0),
          status: fd.get('status'),
          taskDescription: fd.get('taskDescription'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Pengajuan lembur berhasil diperbarui.' : 'Pengajuan lembur berhasil disimpan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * FORM TERPISAH MODUL 5: KINERJA, PELATIHAN & RIWAYAT KARIER (CREATE & EDIT + UPLOAD FILE)
   * ========================================================================*/
  function openPerformanceFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    const initCat = (existing && existing.category) || OPT.PERFORMANCE_CATEGORIES[0];
    openModal({
      title: isEdit ? 'Edit Evaluasi Kinerja / Pencapaian / SP' : 'Tambah Evaluasi Kinerja / Pencapaian / SP',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName}`,
      bodyHtml: `
        <form id="sub-perf-form">
          <div class="form-grid-2">
            <div class="form-group">
              <label>Kategori Evaluasi</label>
              <select name="category" id="perf-cat">${renderSelectOptionsWithCurrent(OPT.PERFORMANCE_CATEGORIES, initCat)}</select>
            </div>
            <div class="form-group"><label>Tanggal <span class="req">*</span></label><input type="date" name="date" required value="${esc((existing && existing.date) || getTodayIso())}" /></div>
            <div class="form-group"><label>Periode / Masa Berlaku</label><input type="text" name="period" value="${esc((existing && existing.period) || '')}" placeholder="Contoh: Semester 2 - 2026 / Berlaku 6 Bulan" /></div>
            <div class="form-group"><label>Penilai / Pemberi Catatan</label><input type="text" name="evaluator" value="${esc((existing && existing.evaluator) || state.session.user.name)}" /></div>

            <div class="form-group" id="perf-score-wrap"><label>Skor KPI / OKR</label><input type="text" name="score" value="${esc((existing && existing.score && existing.score !== '-') ? existing.score : '')}" placeholder="Contoh: 92 / 100" /></div>
            <div class="form-group" id="perf-rating-wrap"><label>Predikat / Penghargaan</label><select name="rating">${renderSelectOptionsWithCurrent(OPT.KPI_RATINGS, (existing && existing.rating) || OPT.KPI_RATINGS[1])}</select></div>

            <div class="form-group col-span-2 hidden" id="perf-sp-wrap">
              <label>Tingkat Pelanggaran / Surat Peringatan (SP)</label>
              <select name="spLevel">${renderSelectOptionsWithCurrent(OPT.SP_LEVELS, (existing && existing.spLevel) || 'SP 1')}</select>
            </div>

            <div class="form-group col-span-2"><label>Ringkasan Evaluasi / Pencapaian / Uraian Pelanggaran</label><textarea name="summary" required placeholder="Tuliskan detail hasil penilaian, pencapaian, atau pelanggaran & tindak lanjut...">${esc((existing && existing.summary) || '')}</textarea></div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti File Dokumen (Form KPI, Piagam, atau Scan SP ke Google Drive)</label>
              <div id="perf-cur-file"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-perf">${isEdit ? 'Simpan Perubahan' : 'Simpan Data'}</button>`
    });

    const getCurAttachment = mountAttachmentEditor('#perf-cur-file', existing && existing.attachment);

    const toggleSp = () => {
      const isSp = $('#perf-cat').value.includes('SP');
      $('#perf-sp-wrap').classList.toggle('hidden', !isSp);
      $('#perf-score-wrap').classList.toggle('hidden', isSp);
      $('#perf-rating-wrap').classList.toggle('hidden', isSp);
    };
    $('#perf-cat').addEventListener('change', toggleSp);
    toggleSp();

    $('#btn-submit-perf').addEventListener('click', async () => {
      const form = $('#sub-perf-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const isSp = String(fd.get('category')).includes('SP');
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui data evaluasi kinerja...' : 'Menyimpan data evaluasi kinerja...');
      try {
        let attachment = getCurAttachment();
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '05_Kinerja_Pelatihan_Karier'
          });
          attachment = up.file;
        }
        await window.HRStorage.saveSubRecord('performance', {
          id: existing ? existing.id : undefined,
          employeeId: emp.id,
          category: fd.get('category'),
          date: fd.get('date'),
          period: fd.get('period'),
          evaluator: fd.get('evaluator'),
          score: isSp ? '-' : (fd.get('score') || '-'),
          rating: isSp ? '' : fd.get('rating'),
          spLevel: isSp ? fd.get('spLevel') : '',
          summary: fd.get('summary'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Data evaluasi/kinerja berhasil diperbarui.' : 'Data evaluasi/kinerja berhasil ditambahkan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  function openDevelopmentFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    const initCat = (existing && existing.category) || OPT.DEVELOPMENT_CATEGORIES[0];
    openModal({
      title: isEdit ? 'Edit Pendidikan, Sertifikasi, Pelatihan & On/Offboarding' : 'Tambah Pendidikan, Sertifikasi, Pelatihan & On/Offboarding',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName}`,
      bodyHtml: `
        <form id="sub-dev-form">
          <div class="form-grid-2">
            <div class="form-group">
              <label>Kategori Pengembangan / Karier</label>
              <select name="category" id="dev-cat">${renderSelectOptionsWithCurrent(OPT.DEVELOPMENT_CATEGORIES, initCat)}</select>
            </div>
            <div class="form-group"><label>Tanggal / Tahun Selesai <span class="req">*</span></label><input type="date" name="date" required value="${esc((existing && existing.date) || getTodayIso())}" /></div>
            <div class="form-group col-span-2"><label>Judul Program / Jurusan / Sertifikasi / Agenda <span class="req">*</span></label><input type="text" name="title" value="${esc((existing && existing.title) || '')}" required placeholder="Contoh: S1 Manajemen / Pelatihan Leadership / Checklist Offboarding" /></div>
            <div class="form-group"><label>Institusi / Penyelenggara / PIC</label><input type="text" name="institution" value="${esc((existing && existing.institution) || '')}" placeholder="Nama Universitas / Lembaga / Divisi HR" /></div>
            <div class="form-group" id="dev-edu-wrap"><label>Jenjang Pendidikan</label><select name="educationLevel">${renderSelectOptionsWithCurrent(OPT.EDUCATION_LEVELS, (existing && existing.educationLevel) || 'D4 / S1')}</select></div>
            <div class="form-group hidden" id="dev-valid-wrap"><label>Masa Berlaku Sertifikat (Opsional)</label><input type="date" name="validUntil" value="${esc((existing && existing.validUntil) || '')}" /></div>
            <div class="form-group col-span-2"><label>Catatan Detail / IPK / Checklist Onboarding-Offboarding</label><textarea name="notes" placeholder="Contoh: IPK 3.70, atau status pengembalian aset laptop & exit interview...">${esc((existing && existing.notes) || '')}</textarea></div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti File Dokumen (Ijazah, Sertifikat, atau Berita Acara ke Google Drive)</label>
              <div id="dev-cur-file"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-dev">${isEdit ? 'Simpan Perubahan' : 'Simpan Data'}</button>`
    });

    const getCurAttachment = mountAttachmentEditor('#dev-cur-file', existing && existing.attachment);

    const toggleDevFields = () => {
      const cat = $('#dev-cat').value;
      $('#dev-edu-wrap').classList.toggle('hidden', cat !== 'Riwayat Pendidikan');
      $('#dev-valid-wrap').classList.toggle('hidden', cat !== 'Sertifikasi');
    };
    $('#dev-cat').addEventListener('change', toggleDevFields);
    toggleDevFields();

    $('#btn-submit-dev').addEventListener('click', async () => {
      const form = $('#sub-dev-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const cat = fd.get('category');
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui data pengembangan & karier...' : 'Menyimpan data pengembangan & karier...');
      try {
        let attachment = getCurAttachment();
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '05_Kinerja_Pelatihan_Karier'
          });
          attachment = up.file;
        }
        await window.HRStorage.saveSubRecord('development', {
          id: existing ? existing.id : undefined,
          employeeId: emp.id,
          category: cat,
          date: fd.get('date'),
          title: fd.get('title'),
          institution: fd.get('institution'),
          educationLevel: cat === 'Riwayat Pendidikan' ? fd.get('educationLevel') : '',
          validUntil: cat === 'Sertifikasi' ? fd.get('validUntil') : '',
          notes: fd.get('notes'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Data pengembangan & karier berhasil diperbarui.' : 'Data pengembangan & karier berhasil ditambahkan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * FORM TERPISAH MODUL 6: PERJALANAN DINAS (CREATE/EDIT + AUTO ALLOWANCE + LAINNYA + PRINT PDF)
   * ========================================================================*/
  function openBusinessTripFormModal(emp, existingTrip = null) {
    const isEdit = Boolean(existingTrip);
    const today = getTodayIso();
    const branches = getMasterList('branches');
    const empGrade = (existingTrip && existingTrip.grade) || (emp.employment && emp.employment.grade) || getMasterList('grades')[0] || '';
    const nextSeq = String((state.data.businessTrips || []).length + 1).padStart(3, '0');
    const defaultLetterNo = (existingTrip && existingTrip.letterNumber) || `SPD/BIE/${new Date().getFullYear()}/${nextSeq}`;

    let currentAttachment = existingTrip ? (existingTrip.attachment || null) : null;
    const initOtherRows = (existingTrip && Array.isArray(existingTrip.otherExpenses) && existingTrip.otherExpenses.length)
      ? existingTrip.otherExpenses.map(x => ({ description: x.description || '', amount: Number(x.amount) || 0 }))
      : [{ description: '', amount: '' }];

    const buildOtherRowHtml = (item, idx) => `
      <div class="bt-other-row" style="display:grid;grid-template-columns:1.5fr 1fr auto;gap:8px;align-items:center;margin-bottom:8px;">
        <input type="text" class="bt-other-desc" value="${esc(item.description || '')}" placeholder="Keterangan (mis: Hotel, Tiket, Transportasi Lokal)" />
        <input type="number" class="bt-other-amount" min="0" step="1" value="${item.amount !== '' && item.amount !== undefined ? esc(item.amount) : ''}" placeholder="Nominal (Rp)" />
        <button type="button" class="btn btn-danger-soft btn-xs bt-other-del" title="Hapus baris">&times;</button>
      </div>
    `;

    openModal({
      title: isEdit ? `Edit Perjalanan Dinas — ${defaultLetterNo}` : 'Form Pembuatan Perjalanan Dinas',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName} (${empGrade})`,
      bodyHtml: `
        <form id="sub-bt-form">
          <div class="alert-inline alert-info" style="margin-bottom:14px;">
            <strong>Perhitungan Otomatis:</strong> Pilih <strong>Tujuan (Perusahaan / Site)</strong>, maka <strong>Allowance / Hari</strong> otomatis terisi berdasarkan <em>Master Data Allowance Dinas</em> untuk <strong>${esc(empGrade)}</strong> dan dijumlahkan dengan <strong>Biaya Lainnya</strong>.
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Nomor Surat Tugas</label>
              <input type="text" name="letterNumber" value="${esc(defaultLetterNo)}" placeholder="SPD/BIE/2026/001" />
            </div>
            <div class="form-group">
              <label>Status Pengajuan</label>
              <select name="status">${renderSelectOptions(['Disetujui', 'Menunggu', 'Selesai', 'Ditolak'], (existingTrip && existingTrip.status) || 'Disetujui')}</select>
            </div>
            <div class="form-group">
              <label>Tujuan (Perusahaan / Site) <span class="req">*</span></label>
              <select name="destination" id="bt-destination" required>
                ${renderSelectOptionsWithCurrent(branches, (existingTrip && existingTrip.destination) || '', '-- Pilih Perusahaan / Site Tujuan --')}
              </select>
            </div>
            <div class="form-group">
              <label>Level / Grade Karyawan (Acuan Tarif)</label>
              <input type="text" name="grade" id="bt-grade" value="${esc(empGrade)}" readonly style="background:#f1f5f9;font-weight:600;" />
            </div>
            <div class="form-group">
              <label>Tanggal Berangkat <span class="req">*</span></label>
              <input type="date" name="startDate" id="bt-start" required value="${esc((existingTrip && existingTrip.startDate) || today)}" />
            </div>
            <div class="form-group">
              <label>Tanggal Pulang <span class="req">*</span></label>
              <input type="date" name="endDate" id="bt-end" required value="${esc((existingTrip && existingTrip.endDate) || today)}" />
            </div>
            <div class="form-group">
              <label>Durasi (Hari)</label>
              <input type="number" name="days" id="bt-days" min="1" step="1" value="${esc((existingTrip && existingTrip.days) || 1)}" required />
            </div>
            <div class="form-group">
              <label>Allowance / Hari (Rp) — Otomatis</label>
              <input type="number" name="dailyAllowance" id="bt-daily-allowance" min="0" step="1" value="${esc((existingTrip && existingTrip.dailyAllowance) || 0)}" required />
              <small id="bt-allowance-hint" style="display:block;font-size:11.5px;color:#64748b;margin-top:4px;">
                ${existingTrip ? `Tarif tercatat: ${formatRupiah(existingTrip.dailyAllowance)}/hari (ubah Tujuan untuk muat ulang tarif Master Data).` : 'Pilih Tujuan (Perusahaan / Site) untuk mengisi nominal Allowance otomatis.'}
              </small>
            </div>

            <!-- MENU LAINNYA (BIAYA TAMBAHAN MANUAL) -->
            <div class="form-group col-span-2" style="background:#f7f9fc;border:1px solid #dfe6f2;border-radius:12px;padding:13px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:13px;color:#233d7e;">Lainnya (Biaya Tambahan Manual)</strong>
                  <div style="font-size:11.5px;color:#64748b;">Isi keterangan &amp; nominal manual (mis: penginapan, tiket, tol, taksi) — otomatis dijumlahkan dengan Travel Allowance.</div>
                </div>
                <button type="button" class="btn btn-outline btn-xs" id="btn-add-bt-other">+ Tambah Lainnya</button>
              </div>
              <div id="bt-other-list">
                ${initOtherRows.map((row, idx) => buildOtherRowHtml(row, idx)).join('')}
              </div>
            </div>

            <!-- RINGKASAN TOTAL KESELURUHAN -->
            <div class="form-group col-span-2" style="background:#eff6ec;border:1px solid #c4deb9;padding:13px 15px;border-radius:12px;">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;color:#435370;margin-bottom:4px;">
                <span>Subtotal Travel Allowance (<span id="bt-total-formula">1 hari &times; Rp 0</span>)</span>
                <strong id="bt-subtotal-allowance">Rp 0</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12.5px;color:#435370;padding-bottom:8px;margin-bottom:8px;border-bottom:1px dashed #b5d5a7;">
                <span>Subtotal Biaya Lainnya</span>
                <strong id="bt-subtotal-other">Rp 0</strong>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#4f813c;">Total Keseluruhan Perjalanan Dinas</span>
                <span style="font-size:22px;font-weight:800;color:#233d7e;" id="bt-total-display">Rp 0</span>
              </div>
              <input type="hidden" name="totalAllowance" id="bt-total-allowance" value="0" />
            </div>

            <div class="form-group col-span-2">
              <label>Keperluan / Agenda Perjalanan Dinas <span class="req">*</span></label>
              <textarea name="purpose" required placeholder="Contoh: Audit cabang, kunjungan operasional, meeting proyek...">${esc((existingTrip && existingTrip.purpose) || '')}</textarea>
            </div>
            <div class="form-group col-span-2">
              <label>Upload / Ganti Lampiran Surat Tugas / Tiket / Bukti (Google Drive — Opsional)</label>
              <div id="bt-current-file-wrap" style="margin-bottom:8px;"></div>
              <input type="file" name="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-submit-bt">${isEdit ? 'Simpan Perubahan' : 'Simpan Perjalanan Dinas'}</button>`,
      size: 'modal-lg'
    });

    const destEl = $('#bt-destination');
    const startEl = $('#bt-start');
    const endEl = $('#bt-end');
    const daysEl = $('#bt-days');
    const dailyEl = $('#bt-daily-allowance');
    const hintEl = $('#bt-allowance-hint');
    const subAllowEl = $('#bt-subtotal-allowance');
    const subOtherEl = $('#bt-subtotal-other');
    const totalDisp = $('#bt-total-display');
    const totalFormula = $('#bt-total-formula');
    const totalHidden = $('#bt-total-allowance');
    const otherListEl = $('#bt-other-list');
    const curFileWrap = $('#bt-current-file-wrap');

    const renderCurrentFileBadge = () => {
      if (!currentAttachment) {
        curFileWrap.innerHTML = '';
        return;
      }
      curFileWrap.innerHTML = `
        <div class="upload-file-preview" style="margin-top:0;">
          <span>📎</span>
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(currentAttachment.fileName)}</strong>
            <small style="color:#64748b;">Lampiran saat ini — pilih file baru di bawah jika ingin mengganti</small>
          </div>
          <button type="button" class="btn btn-danger-soft btn-xs" id="bt-remove-current-file">Hapus File</button>
        </div>
      `;
      const remBtn = $('#bt-remove-current-file');
      if (remBtn) {
        remBtn.addEventListener('click', () => {
          currentAttachment = null;
          renderCurrentFileBadge();
        });
      }
    };
    renderCurrentFileBadge();

    const readOtherExpenses = () => {
      return $$('.bt-other-row', otherListEl).map(row => ({
        description: $('.bt-other-desc', row).value.trim(),
        amount: Math.max(0, Number($('.bt-other-amount', row).value || 0))
      })).filter(x => x.description || x.amount > 0);
    };

    const updateTotal = () => {
      const days = Math.max(1, Number(daysEl.value || 1));
      const daily = Math.max(0, Number(dailyEl.value || 0));
      const travelSub = days * daily;
      const otherSub = $$('.bt-other-amount', otherListEl).reduce((s, inp) => s + Math.max(0, Number(inp.value || 0)), 0);
      const grand = travelSub + otherSub;

      totalHidden.value = travelSub;
      totalFormula.textContent = `${days} hari × ${formatRupiah(daily)}`;
      subAllowEl.textContent = formatRupiah(travelSub);
      subOtherEl.textContent = formatRupiah(otherSub);
      totalDisp.textContent = formatRupiah(grand);
    };

    const bindOtherRowEvents = () => {
      $$('.bt-other-amount', otherListEl).forEach(inp => {
        inp.oninput = updateTotal;
      });
      $$('.bt-other-del', otherListEl).forEach(btn => {
        btn.onclick = () => {
          const rows = $$('.bt-other-row', otherListEl);
          if (rows.length <= 1) {
            $('.bt-other-desc', rows[0]).value = '';
            $('.bt-other-amount', rows[0]).value = '';
          } else {
            btn.closest('.bt-other-row').remove();
          }
          updateTotal();
        };
      });
    };

    $('#btn-add-bt-other').addEventListener('click', () => {
      const div = document.createElement('div');
      div.innerHTML = buildOtherRowHtml({ description: '', amount: '' }, 0);
      otherListEl.appendChild(div.firstElementChild);
      bindOtherRowEvents();
    });

    const recalcDays = () => {
      const s = new Date(startEl.value);
      const e = new Date(endEl.value);
      if (!isNaN(s) && !isNaN(e) && e >= s) {
        daysEl.value = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
      }
      updateTotal();
    };

    const applyAutoAllowance = () => {
      const branch = destEl.value;
      if (!branch) {
        dailyEl.value = 0;
        hintEl.textContent = 'Pilih Tujuan (Perusahaan / Site) untuk mengisi nominal Allowance otomatis.';
        hintEl.style.color = '#64748b';
        updateTotal();
        return;
      }
      const rule = findTravelAllowanceRule(branch, empGrade);
      if (rule) {
        dailyEl.value = Number(rule.dailyAllowance || 0);
        hintEl.textContent = `✓ Otomatis dari Master Data: ${branch} × ${empGrade} = ${formatRupiah(rule.dailyAllowance)}/hari`;
        hintEl.style.color = '#4f813c';
      } else {
        dailyEl.value = 0;
        hintEl.textContent = `⚠ Tarif untuk "${branch}" & "${empGrade}" belum diatur di Master Data → Allowance Dinas (dapat diisi manual atau atur di Master Data).`;
        hintEl.style.color = '#c87a10';
      }
      updateTotal();
    };

    destEl.addEventListener('change', applyAutoAllowance);
    startEl.addEventListener('change', recalcDays);
    endEl.addEventListener('change', recalcDays);
    daysEl.addEventListener('input', updateTotal);
    dailyEl.addEventListener('input', updateTotal);

    bindOtherRowEvents();
    updateTotal();

    $('#btn-submit-bt').addEventListener('click', async () => {
      const form = $('#sub-bt-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const file = form.querySelector('input[type="file"]').files[0];

      setLoading(true, isEdit ? 'Memperbarui data perjalanan dinas...' : 'Menyimpan data perjalanan dinas...');
      try {
        let attachment = currentAttachment;
        if (file) {
          const up = await window.HRStorage.uploadFile(file, {
            employeeId: emp.id,
            employeeCode: emp.employment.employeeCode,
            employeeName: emp.personal.fullName,
            category: '06_Perjalanan_Dinas'
          });
          attachment = up.file;
        }
        const days = Math.max(1, Number(fd.get('days') || 1));
        const daily = Math.max(0, Number(fd.get('dailyAllowance') || 0));
        const travelSub = days * daily;
        const otherExpenses = readOtherExpenses();
        const otherTotal = otherExpenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        const grandTotal = travelSub + otherTotal;

        await window.HRStorage.saveSubRecord('businessTrips', {
          id: existingTrip ? existingTrip.id : undefined,
          employeeId: emp.id,
          letterNumber: fd.get('letterNumber'),
          destination: fd.get('destination'),
          grade: empGrade,
          startDate: fd.get('startDate'),
          endDate: fd.get('endDate'),
          days: days,
          dailyAllowance: daily,
          totalAllowance: travelSub,
          otherExpenses: otherExpenses,
          otherTotal: otherTotal,
          grandTotal: grandTotal,
          status: fd.get('status'),
          purpose: fd.get('purpose'),
          attachment
        });
        closeModal();
        toast(isEdit ? 'Perjalanan dinas berhasil diperbarui.' : 'Perjalanan dinas berhasil disimpan.', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * PRINT / EXPORT PDF SURAT PERJALANAN DINAS (SPD) PT BIE
   * ========================================================================*/
  function buildBusinessTripPrintableHtml(emp, trip) {
    const p = emp.personal || {};
    const em = emp.employment || {};
    const travelSub = Number(trip.totalAllowance) || ((Number(trip.days) || 0) * (Number(trip.dailyAllowance) || 0));
    const otherList = Array.isArray(trip.otherExpenses) ? trip.otherExpenses : [];
    const otherSub = otherList.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const grandTotal = getTripGrandTotal(trip);
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;

    const expenseRows = [
      `<tr>
        <td style="text-align:center;">1</td>
        <td><strong>Travel Allowance</strong> (${esc(trip.destination)} &bull; ${esc(trip.grade || em.grade || '-')})</td>
        <td style="text-align:center;">${esc(trip.days)} hari &times; ${formatRupiah(trip.dailyAllowance)}</td>
        <td style="text-align:right;font-weight:700;">${formatRupiah(travelSub)}</td>
      </tr>`,
      ...otherList.map((item, i) => `
        <tr>
          <td style="text-align:center;">${i + 2}</td>
          <td><strong>Lainnya:</strong> ${esc(item.description || 'Biaya Tambahan')}</td>
          <td style="text-align:center;">Manual</td>
          <td style="text-align:right;font-weight:600;">${formatRupiah(item.amount)}</td>
        </tr>
      `)
    ].join('');

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>SPD_${esc(trip.letterNumber || 'PT_BIE')}_${esc(p.fullName || '')}</title>
  <style>
    @page { size: A4; margin: 14mm 16mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #142240; margin: 0; font-size: 12.5px; line-height: 1.5; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 14px; border-bottom: 3px solid #233d7e; position: relative; }
    .header::after { content: ''; position: absolute; left: 0; bottom: -6px; width: 35%; height: 3px; background: #669B51; }
    .header img { height: 46px; object-fit: contain; }
    .header-title { text-align: right; }
    .header-title h1 { margin: 0; font-size: 18px; color: #233d7e; letter-spacing: 0.03em; }
    .header-title p { margin: 2px 0 0; font-size: 11.5px; color: #435370; }
    .meta-bar { margin: 16px 0 14px; display: flex; justify-content: space-between; background: #f3f6fb; padding: 10px 14px; border-radius: 8px; border-left: 4px solid #669B51; }
    .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #233d7e; margin: 16px 0 8px; }
    table.info { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    table.info td { padding: 5px 8px; vertical-align: top; border-bottom: 1px solid #edf1fa; }
    table.info td.lbl { width: 22%; color: #546480; font-weight: 600; }
    table.info td.val { width: 28%; font-weight: 600; color: #142240; }
    table.cost { width: 100%; border-collapse: collapse; margin-top: 6px; }
    table.cost th { background: #233d7e; color: #fff; padding: 8px 10px; text-align: left; font-size: 11.5px; text-transform: uppercase; }
    table.cost td { padding: 8px 10px; border-bottom: 1px solid #dfe6f2; }
    table.cost tr.total-row td { background: #eff6ec; border-top: 2px solid #669B51; border-bottom: 2px solid #233d7e; font-size: 13.5px; font-weight: 800; color: #233d7e; }
    .purpose-box { background: #fafcff; border: 1px solid #dfe6f2; border-radius: 8px; padding: 10px 12px; min-height: 46px; }
    .foot-note { margin-top: 26px; font-size: 10.5px; color: #64748b; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="header-title">
      <h1>SURAT PERJALANAN DINAS</h1>
      <p>PT Bumiyasa Indonesia Energi &bull; Divisi Human Resources</p>
    </div>
  </div>

  <div class="meta-bar">
    <div><strong>No. Surat Tugas:</strong> ${esc(trip.letterNumber || '-')}</div>
    <div><strong>Status:</strong> ${esc(trip.status || '-')} &nbsp;|&nbsp; <strong>Tgl Cetak:</strong> ${formatDate(getTodayIso())}</div>
  </div>

  <div class="section-title">A. Identitas Karyawan</div>
  <table class="info">
    <tr>
      <td class="lbl">Nama Lengkap</td><td class="val">${esc(p.fullName || '-')}</td>
      <td class="lbl">NIP</td><td class="val">${esc(em.employeeCode || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Jabatan / Posisi</td><td class="val">${esc(em.position || '-')}</td>
      <td class="lbl">Departemen / Divisi</td><td class="val">${esc(em.department || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Level / Grade</td><td class="val">${esc(trip.grade || em.grade || '-')}</td>
      <td class="lbl">Perusahaan / Site Asal</td><td class="val">${esc(em.branch || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Atasan Langsung</td><td class="val">${esc(em.directManager || '-')}</td>
      <td class="lbl">No. Telepon / WA</td><td class="val">${esc(p.phone || '-')}</td>
    </tr>
  </table>

  <div class="section-title">B. Detail Perjalanan Dinas</div>
  <table class="info">
    <tr>
      <td class="lbl">Tujuan (Perusahaan / Site)</td><td class="val">${esc(trip.destination || '-')}</td>
      <td class="lbl">Durasi</td><td class="val">${esc(trip.days)} hari</td>
    </tr>
    <tr>
      <td class="lbl">Tanggal Berangkat</td><td class="val">${formatDate(trip.startDate)}</td>
      <td class="lbl">Tanggal Pulang</td><td class="val">${formatDate(trip.endDate)}</td>
    </tr>
  </table>
  <div style="font-size:11.5px;font-weight:600;color:#546480;margin-bottom:4px;">Keperluan / Agenda Perjalanan Dinas:</div>
  <div class="purpose-box">${esc(trip.purpose || '-')}</div>

  <div class="section-title">C. Rincian Biaya &amp; Travel Allowance</div>
  <table class="cost">
    <thead>
      <tr>
        <th style="width:45px;text-align:center;">No</th>
        <th>Komponen Biaya</th>
        <th style="width:190px;text-align:center;">Perhitungan</th>
        <th style="width:150px;text-align:right;">Nominal (Rp)</th>
      </tr>
    </thead>
    <tbody>
      ${expenseRows}
      <tr class="total-row">
        <td colspan="3" style="text-align:right;">TOTAL KESELURUHAN BIAYA PERJALANAN DINAS</td>
        <td style="text-align:right;">${formatRupiah(grandTotal)}</td>
      </tr>
    </tbody>
  </table>

  <div class="foot-note">Dokumen ini diterbitkan melalui Sistem Database HR PT BIE &bull; Simpan sebagai PDF melalui dialog Print browser (Ctrl+P / Save as PDF).</div>
</body>
</html>`;
  }

  function openPrintablePdfModal(modalTitle, htmlDoc) {
    openModal({
      title: modalTitle,
      subtitle: 'Format kertas A4 — klik "Print / Simpan sebagai PDF" lalu pilih "Save as PDF" untuk mengunduh file .pdf',
      bodyHtml: `
        <div style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#f8fafc;">
          <iframe id="bt-print-iframe" style="width:100%;height:64vh;border:none;background:#fff;"></iframe>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-close-modal>Tutup</button>
        <button type="button" class="btn btn-primary" id="btn-trigger-bt-print">🖨️ Print / Simpan sebagai PDF (A4)</button>
      `,
      size: 'modal-xl'
    });

    const iframe = $('#bt-print-iframe');
    iframe.srcdoc = htmlDoc;

    $('#btn-trigger-bt-print').addEventListener('click', () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {
        const w = window.open('', '_blank', 'width=900,height=700');
        if (w) {
          w.document.open();
          w.document.write(htmlDoc);
          w.document.close();
          w.focus();
          setTimeout(() => w.print(), 250);
        }
      }
    });
  }

  function buildA4BaseStyles() {
    return `
      @page { size: A4 portrait; margin: 14mm 16mm; }
      * { box-sizing: border-box; }
      body { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #142240; margin: 0; font-size: 12.5px; line-height: 1.55; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 14px; border-bottom: 3px solid #233d7e; position: relative; }
      .header::after { content: ''; position: absolute; left: 0; bottom: -6px; width: 35%; height: 3px; background: #669B51; }
      .header img { height: 46px; object-fit: contain; }
      .header-title { text-align: right; }
      .header-title h1 { margin: 0; font-size: 18px; color: #233d7e; letter-spacing: 0.03em; }
      .header-title p { margin: 2px 0 0; font-size: 11.5px; color: #435370; }
      .meta-bar { margin: 16px 0 14px; display: flex; justify-content: space-between; background: #f3f6fb; padding: 10px 14px; border-radius: 8px; border-left: 4px solid #669B51; }
      .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #233d7e; margin: 16px 0 8px; }
      table.info { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      table.info td { padding: 6px 8px; vertical-align: top; border-bottom: 1px solid #edf1fa; }
      table.info td.lbl { width: 22%; color: #546480; font-weight: 600; }
      table.info td.val { width: 28%; font-weight: 600; color: #142240; }
      .detail-box { background: #fafcff; border: 1px solid #dfe6f2; border-radius: 8px; padding: 11px 13px; min-height: 54px; }
      .highlight-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
      .highlight-card { background: #f3f6fb; border: 1px solid #c5d2ee; border-radius: 8px; padding: 10px 12px; }
      .highlight-card.green { background: #eff6ec; border-color: #c4deb9; }
      .highlight-card small { display: block; font-size: 10.5px; color: #546480; font-weight: 700; text-transform: uppercase; }
      .highlight-card strong { font-size: 16px; color: #233d7e; }
      .highlight-card.green strong { color: #4f813c; }
      .foot-note { margin-top: 26px; font-size: 10.5px; color: #64748b; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
    `;
  }

  function openLeavePrintModal(emp, leave) {
    const p = emp.personal || {};
    const em = emp.employment || {};
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;
    const annualQuota = Number(em.annualLeaveQuota !== undefined ? em.annualLeaveQuota : 12);
    const usedAnnual = (state.data.leaves || [])
      .filter(l => l.employeeId === emp.id && l.leaveType === 'Cuti Tahunan' && l.status === 'Disetujui')
      .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
    const remainingAnnual = Math.max(0, annualQuota - usedAnnual);

    const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Cuti_Izin_${esc(em.employeeCode || '')}_${esc(p.fullName || '')}</title>
  <style>${buildA4BaseStyles()}</style>
</head>
<body>
  <div class="header">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="header-title">
      <h1>FORMULIR PENGAJUAN CUTI / IZIN</h1>
      <p>PT Bumiyasa Indonesia Energi &bull; Divisi Human Resources</p>
    </div>
  </div>

  <div class="meta-bar">
    <div><strong>Jenis Cuti / Izin:</strong> ${esc(leave.leaveType || '-')}</div>
    <div><strong>Status:</strong> ${esc(leave.status || '-')} &nbsp;|&nbsp; <strong>Tgl Cetak:</strong> ${formatDate(getTodayIso())}</div>
  </div>

  <div class="section-title">A. Identitas Karyawan</div>
  <table class="info">
    <tr>
      <td class="lbl">Nama Lengkap</td><td class="val">${esc(p.fullName || '-')}</td>
      <td class="lbl">NIP</td><td class="val">${esc(em.employeeCode || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Jabatan / Posisi</td><td class="val">${esc(em.position || '-')}</td>
      <td class="lbl">Departemen / Divisi</td><td class="val">${esc(em.department || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Level / Grade</td><td class="val">${esc(em.grade || '-')}</td>
      <td class="lbl">Perusahaan / Site</td><td class="val">${esc(em.branch || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Atasan Langsung</td><td class="val">${esc(em.directManager || '-')}</td>
      <td class="lbl">No. Telepon / WA</td><td class="val">${esc(p.phone || '-')}</td>
    </tr>
  </table>

  <div class="section-title">B. Rincian Pengajuan Cuti / Izin</div>
  <table class="info">
    <tr>
      <td class="lbl">Jenis Cuti / Izin</td><td class="val">${esc(leave.leaveType || '-')}</td>
      <td class="lbl">Status Persetujuan</td><td class="val">${esc(leave.status || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Tanggal Mulai</td><td class="val">${formatDate(leave.startDate)}</td>
      <td class="lbl">Tanggal Selesai</td><td class="val">${formatDate(leave.endDate)}</td>
    </tr>
    <tr>
      <td class="lbl">Durasi Cuti / Izin</td><td class="val">${esc(leave.days)} hari</td>
      <td class="lbl">Lampiran Dokumen</td><td class="val">${esc((leave.attachment && leave.attachment.fileName) || '-')}</td>
    </tr>
  </table>

  <div class="highlight-strip">
    <div class="highlight-card">
      <small>Kuota Cuti Tahunan</small>
      <strong>${annualQuota} hari</strong>
    </div>
    <div class="highlight-card">
      <small>Cuti Tahunan Terpakai</small>
      <strong>${usedAnnual} hari</strong>
    </div>
    <div class="highlight-card green">
      <small>Sisa Kuota Cuti Tahunan</small>
      <strong>${remainingAnnual} hari</strong>
    </div>
  </div>

  <div style="font-size:11.5px;font-weight:600;color:#546480;margin:10px 0 4px;">Alasan / Keterangan Pengajuan:</div>
  <div class="detail-box">${esc(leave.reason || '-')}</div>

  <div class="foot-note">Dokumen ini diterbitkan melalui Sistem Database HR PT BIE &bull; Ukuran cetak A4 (Ctrl+P / Save as PDF).</div>
</body>
</html>`;

    openPrintablePdfModal(`Pratinjau Cetak PDF (A4) — ${leave.leaveType || 'Cuti / Izin'}`, htmlDoc);
  }

  function openOvertimePrintModal(emp, ot) {
    const p = emp.personal || {};
    const em = emp.employment || {};
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;

    const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Lembur_${esc(em.employeeCode || '')}_${esc(p.fullName || '')}_${esc(ot.date || '')}</title>
  <style>${buildA4BaseStyles()}</style>
</head>
<body>
  <div class="header">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="header-title">
      <h1>SURAT PERINTAH &amp; PENGAJUAN LEMBUR</h1>
      <p>PT Bumiyasa Indonesia Energi &bull; Divisi Human Resources</p>
    </div>
  </div>

  <div class="meta-bar">
    <div><strong>Tanggal Lembur:</strong> ${formatDate(ot.date)}</div>
    <div><strong>Status:</strong> ${esc(ot.status || '-')} &nbsp;|&nbsp; <strong>Tgl Cetak:</strong> ${formatDate(getTodayIso())}</div>
  </div>

  <div class="section-title">A. Identitas Karyawan</div>
  <table class="info">
    <tr>
      <td class="lbl">Nama Lengkap</td><td class="val">${esc(p.fullName || '-')}</td>
      <td class="lbl">NIP</td><td class="val">${esc(em.employeeCode || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Jabatan / Posisi</td><td class="val">${esc(em.position || '-')}</td>
      <td class="lbl">Departemen / Divisi</td><td class="val">${esc(em.department || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Level / Grade</td><td class="val">${esc(em.grade || '-')}</td>
      <td class="lbl">Perusahaan / Site</td><td class="val">${esc(em.branch || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Atasan Langsung</td><td class="val">${esc(em.directManager || '-')}</td>
      <td class="lbl">No. Telepon / WA</td><td class="val">${esc(p.phone || '-')}</td>
    </tr>
  </table>

  <div class="section-title">B. Rincian Pelaksanaan Lembur</div>
  <table class="info">
    <tr>
      <td class="lbl">Tanggal Lembur</td><td class="val">${formatDate(ot.date)}</td>
      <td class="lbl">Status Persetujuan</td><td class="val">${esc(ot.status || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Jam Mulai</td><td class="val">${esc(ot.startTime || '-')}</td>
      <td class="lbl">Jam Selesai</td><td class="val">${esc(ot.endTime || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Total Jam Lembur</td><td class="val">${esc(ot.hours)} jam</td>
      <td class="lbl">Lampiran SPL</td><td class="val">${esc((ot.attachment && ot.attachment.fileName) || '-')}</td>
    </tr>
  </table>

  <div class="highlight-strip">
    <div class="highlight-card">
      <small>Jam Mulai &ndash; Selesai</small>
      <strong>${esc(ot.startTime || '-')} &ndash; ${esc(ot.endTime || '-')}</strong>
    </div>
    <div class="highlight-card green">
      <small>Total Durasi Lembur</small>
      <strong>${esc(ot.hours)} jam</strong>
    </div>
    <div class="highlight-card">
      <small>Status Pengajuan</small>
      <strong>${esc(ot.status || '-')}</strong>
    </div>
  </div>

  <div style="font-size:11.5px;font-weight:600;color:#546480;margin:10px 0 4px;">Deskripsi Pekerjaan / Keperluan Lembur:</div>
  <div class="detail-box">${esc(ot.taskDescription || '-')}</div>

  <div class="foot-note">Dokumen ini diterbitkan melalui Sistem Database HR PT BIE &bull; Ukuran cetak A4 (Ctrl+P / Save as PDF).</div>
</body>
</html>`;

    openPrintablePdfModal(`Pratinjau Cetak PDF (A4) — Pengajuan Lembur (${formatDate(ot.date)})`, htmlDoc);
  }

  function openBusinessTripPrintModal(emp, trip) {
    const htmlDoc = buildBusinessTripPrintableHtml(emp, trip);
    openPrintablePdfModal(`Pratinjau Cetak PDF (A4) — ${trip.letterNumber || 'Perjalanan Dinas'}`, htmlDoc);
  }

  /* ==========================================================================
   * FORM & CETAK PDF (ISO A4) SURAT TUGAS RESMI PT BUMIYASA INDONESIA ENERGI
   * ========================================================================*/
  const DEFAULT_BIE_OFFICE_ADDR = 'Gandaria 8 Office tower 6th Floor Unit G, Jl. Iskandar Muda Gandaria City, Superblok Kec. Kebayoran Lama, Jakarta Selatan.';

  function openAssignmentLetterFormModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    const today = getTodayIso();
    const branches = getMasterList('branches');
    const allEmps = (state.data.employees || [])
      .filter(e => e.personal && e.personal.fullName)
      .sort((a, b) => a.personal.fullName.localeCompare(b.personal.fullName, 'id'));

    const findEmpPositionByName = (name) => {
      const found = allEmps.find(e => e.personal.fullName === name);
      if (found) return (found.employment && found.employment.position) || '';
      if (name === 'Irawan Hari Putranto') return 'Direktur';
      if (name === 'Duhita Anggi Pinasthika') return 'HR Departement';
      return '';
    };

    const empFullName = (emp && emp.personal && emp.personal.fullName) || '';
    const empPosition = (emp && emp.employment && emp.employment.position) || '';

    const defaultAssignorName = (existing && existing.assignorName)
      || (allEmps.find(e => e.personal.fullName === 'Irawan Hari Putranto') ? 'Irawan Hari Putranto' : (allEmps[0] ? allEmps[0].personal.fullName : 'Irawan Hari Putranto'));
    const defaultAssignorPos = (existing && existing.assignorPosition) || findEmpPositionByName(defaultAssignorName) || 'Direktur';

    const defaultApproverName = (existing && existing.approverName)
      || (allEmps.find(e => e.personal.fullName === 'Duhita Anggi Pinasthika') ? 'Duhita Anggi Pinasthika' : (allEmps[0] ? allEmps[0].personal.fullName : 'Duhita Anggi Pinasthika'));
    const defaultApproverPos = (existing && existing.approverPosition) || findEmpPositionByName(defaultApproverName) || 'HR Departement';

    const init = {
      letterNumber: (existing && existing.letterNumber) || '',
      issueDate: (existing && existing.issueDate) || today,
      assignorName: defaultAssignorName,
      assignorPosition: defaultAssignorPos,
      assignorAddress: (existing && existing.assignorAddress) || DEFAULT_BIE_OFFICE_ADDR,
      assigneeName: empFullName,
      assigneePosition: empPosition,
      assigneeAddress: (existing && existing.assigneeAddress) || DEFAULT_BIE_OFFICE_ADDR,
      travelDate: (existing && existing.travelDate) || '',
      destination: (existing && existing.destination) || '',
      activity: (existing && existing.activity) || '',
      approverName: defaultApproverName,
      approverPosition: defaultApproverPos
    };

    const empNamesSet = new Set(allEmps.map(e => e.personal.fullName));
    const buildEmployeeSelectOptions = (selectedName, selectedPos) =>
      (selectedName && !empNamesSet.has(selectedName)
        ? `<option value="${esc(selectedName)}" selected>${esc(selectedName)} — ${esc(selectedPos)}</option>`
        : '') +
      allEmps.map(e => {
        const nm = e.personal.fullName;
        const pos = (e.employment && e.employment.position) || '-';
        return `<option value="${esc(nm)}" ${nm === selectedName ? 'selected' : ''}>${esc(nm)} — ${esc(pos)}</option>`;
      }).join('');

    const assignorOptionsHtml = buildEmployeeSelectOptions(init.assignorName, init.assignorPosition);
    const approverOptionsHtml = buildEmployeeSelectOptions(init.approverName, init.approverPosition);

    openModal({
      title: isEdit ? 'Edit Form Surat Tugas' : 'Buat Form Surat Tugas',
      subtitle: 'Format resmi PT Bumiyasa Indonesia Energi — dapat langsung dicetak / diunduh sebagai file .pdf',
      bodyHtml: `
        <form id="sub-st-form">
          <div class="form-section-title" style="margin-top:0;">Yang Bertanda Tangan Dibawah Ini (Pemberi Tugas)</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Nama Pemberi Tugas <span class="req">*</span></label>
              <select name="assignorName" id="st-assignor-name" required>
                ${assignorOptionsHtml}
              </select>
            </div>
            <div class="form-group">
              <label>Jabatan Pemberi Tugas (Otomatis)</label>
              <input type="text" name="assignorPosition" id="st-assignor-pos" value="${esc(init.assignorPosition)}" readonly style="background:#f1f5f9;font-weight:600;" required />
            </div>
            <div class="form-group col-span-2">
              <label>Alamat Kantor</label>
              <textarea name="assignorAddress" rows="2" required>${esc(init.assignorAddress)}</textarea>
            </div>
          </div>

          <div class="form-section-title">Dengan Ini Menugaskan (Isian Surat Tugas)</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Nama (Otomatis dari Profil Karyawan)</label>
              <input type="text" name="assigneeName" id="st-assignee-name" value="${esc(init.assigneeName)}" readonly style="background:#f1f5f9;font-weight:600;" required />
            </div>
            <div class="form-group">
              <label>Jabatan (Otomatis sesuai Nama)</label>
              <input type="text" name="assigneePosition" id="st-assignee-pos" value="${esc(init.assigneePosition)}" readonly style="background:#f1f5f9;font-weight:600;" required />
            </div>
            <div class="form-group col-span-2">
              <label>Alamat</label>
              <textarea name="assigneeAddress" rows="2" required>${esc(init.assigneeAddress)}</textarea>
            </div>
            <div class="form-group">
              <label>Tanggal Perjalanan <span class="req">*</span></label>
              <input type="text" name="travelDate" value="${esc(init.travelDate)}" required placeholder="Contoh: 19 – 21 Januari 2026" />
            </div>
            <div class="form-group">
              <label>Tujuan Perjalanan <span class="req">*</span></label>
              <input type="text" name="destination" list="st-branch-list" value="${esc(init.destination)}" required placeholder="Ketik tujuan atau pilih Perusahaan / Site" />
              <datalist id="st-branch-list">
                ${branches.map(b => `<option value="${esc(b)}"></option>`).join('')}
              </datalist>
            </div>
            <div class="form-group col-span-2">
              <label>Kegiatan <span class="req">*</span></label>
              <textarea name="activity" rows="3" required placeholder="Tuliskan uraian kegiatan perjalanan dinas...">${esc(init.activity)}</textarea>
            </div>
          </div>

          <div class="form-section-title">Tanggal Pembuatan &amp; Mengetahui</div>
          <div class="form-grid-3">
            <div class="form-group">
              <label>Tanggal Pembuatan Surat <span class="req">*</span></label>
              <input type="date" name="issueDate" value="${esc(init.issueDate)}" required />
            </div>
            <div class="form-group">
              <label>Mengetahui (Nama) <span class="req">*</span></label>
              <select name="approverName" id="st-approver-name" required>
                ${approverOptionsHtml}
              </select>
            </div>
            <div class="form-group">
              <label>Mengetahui (Jabatan) — Otomatis</label>
              <input type="text" name="approverPosition" id="st-approver-pos" value="${esc(init.approverPosition)}" readonly style="background:#f1f5f9;font-weight:600;" required />
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-close-modal>Batal</button>
        <button type="button" class="btn btn-outline" id="btn-save-st-only">${isEdit ? 'Simpan Perubahan' : 'Simpan Surat Tugas'}</button>
        <button type="button" class="btn btn-primary" id="btn-save-st-print">🖨️ Simpan &amp; Print PDF</button>
      `,
      size: 'modal-lg'
    });

    // Otomatis isi Jabatan Pemberi Tugas & Mengetahui sesuai nama karyawan yang dipilih
    const assignorSel = $('#st-assignor-name');
    const assignorPosInp = $('#st-assignor-pos');
    assignorSel.addEventListener('change', () => {
      assignorPosInp.value = findEmpPositionByName(assignorSel.value) || '-';
    });

    const approverSel = $('#st-approver-name');
    const approverPosInp = $('#st-approver-pos');
    approverSel.addEventListener('change', () => {
      approverPosInp.value = findEmpPositionByName(approverSel.value) || '-';
    });

    const handleSubmitSt = async (openPrintAfter) => {
      const form = $('#sub-st-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const record = {
        id: existing ? existing.id : undefined,
        employeeId: emp.id,
        issueDate: fd.get('issueDate') || today,
        assignorName: fd.get('assignorName'),
        assignorPosition: fd.get('assignorPosition'),
        assignorAddress: fd.get('assignorAddress'),
        assigneeName: fd.get('assigneeName'),
        assigneePosition: fd.get('assigneePosition'),
        assigneeAddress: fd.get('assigneeAddress'),
        travelDate: fd.get('travelDate'),
        destination: fd.get('destination'),
        activity: fd.get('activity'),
        approverName: fd.get('approverName'),
        approverPosition: fd.get('approverPosition')
      };

      setLoading(true, isEdit ? 'Memperbarui Surat Tugas...' : 'Menyimpan Surat Tugas...');
      try {
        const saved = await window.HRStorage.saveSubRecord('assignmentLetters', record);
        state.profileSubTab6 = 'letters';
        closeModal();
        toast(isEdit ? 'Surat Tugas berhasil diperbarui.' : 'Surat Tugas berhasil dibuat!', 'success');
        await refreshAllData(true);
        if (openPrintAfter) {
          openAssignmentLetterPrintModal(saved || record);
        }
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    };

    $('#btn-save-st-only').addEventListener('click', () => handleSubmitSt(false));
    $('#btn-save-st-print').addEventListener('click', () => handleSubmitSt(true));
  }

  function buildAssignmentLetterPrintableHtml(st) {
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;
    const formattedIssueDate = formatDateLongId(st.issueDate || getTodayIso());

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Surat_Tugas_${esc(st.assigneeName || 'PT_BIE')}_${esc(st.issueDate || '')}</title>
  <style>
    @page { size: 210mm 297mm; margin: 18mm 22mm 20mm 22mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Calibri, Arial, sans-serif;
      color: #111827;
      margin: 0;
      font-size: 13px;
      line-height: 1.65;
      background: #ffffff;
    }
    .letterhead {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
      border-bottom: 3px solid #233d7e;
      position: relative;
      margin-bottom: 26px;
    }
    .letterhead::after {
      content: '';
      position: absolute;
      left: 0;
      bottom: -6px;
      width: 34%;
      height: 3px;
      background: #669B51;
    }
    .letterhead img {
      height: 48px;
      object-fit: contain;
    }
    .letterhead-addr {
      text-align: right;
      font-size: 10.5px;
      line-height: 1.45;
      color: #435370;
      max-width: 320px;
    }
    .letterhead-addr strong {
      display: block;
      font-size: 12px;
      color: #233d7e;
    }
    .doc-title {
      text-align: center;
      margin: 0 0 24px;
    }
    .doc-title h1 {
      display: inline-block;
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #142240;
      border-bottom: 2px solid #142240;
      padding-bottom: 3px;
    }
    .lead-line {
      margin: 0 0 8px;
      font-weight: 500;
    }
    .lead-line.spaced {
      margin-top: 18px;
    }
    table.fields {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    table.fields td {
      padding: 3.5px 0;
      vertical-align: top;
    }
    table.fields td.lbl {
      width: 158px;
      white-space: nowrap;
    }
    table.fields td.sep {
      width: 16px;
      text-align: center;
    }
    table.fields td.val {
      white-space: pre-wrap;
    }
    .closing {
      margin: 22px 0 28px;
    }
    .date-company {
      margin-bottom: 24px;
      line-height: 1.6;
    }
    .date-company strong {
      display: block;
      color: #142240;
    }
    .sig-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
    }
    .sig-table td {
      width: 50%;
      vertical-align: top;
      text-align: center;
      padding: 0 12px;
    }
    .sig-heading {
      margin-bottom: 72px;
      font-weight: 500;
    }
    .sig-name {
      font-weight: 700;
      text-decoration: underline;
    }
    .sig-role {
      margin-top: 2px;
    }
  </style>
</head>
<body>
  <div class="letterhead">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="letterhead-addr">
      <strong>PT Bumiyasa Indonesia Energi</strong>
      Gandaria 8 Office Tower 6th Floor Unit G, Jl. Iskandar Muda<br />
      Gandaria City Superblok, Kec. Kebayoran Lama, Jakarta Selatan
    </div>
  </div>

  <div class="doc-title">
    <h1>Surat Tugas</h1>
  </div>

  <p class="lead-line">Yang Bertanda tangan Dibawah ini :</p>
  <table class="fields">
    <tr>
      <td class="lbl">Nama</td>
      <td class="sep">:</td>
      <td class="val"><strong>${esc(st.assignorName || 'Irawan Hari Putranto')}</strong></td>
    </tr>
    <tr>
      <td class="lbl">Jabatan</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.assignorPosition || 'Direktur')}</td>
    </tr>
    <tr>
      <td class="lbl">Alamat</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.assignorAddress || DEFAULT_BIE_OFFICE_ADDR)}</td>
    </tr>
  </table>

  <p class="lead-line spaced">Dengan ini menugaskan :</p>
  <table class="fields">
    <tr>
      <td class="lbl">Nama</td>
      <td class="sep">:</td>
      <td class="val"><strong>${esc(st.assigneeName || '-')}</strong></td>
    </tr>
    <tr>
      <td class="lbl">Jabatan</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.assigneePosition || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Alamat</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.assigneeAddress || DEFAULT_BIE_OFFICE_ADDR)}</td>
    </tr>
    <tr>
      <td class="lbl">Tanggal Perjalanan</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.travelDate || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Tujuan Perjalanan</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.destination || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Kegiatan</td>
      <td class="sep">:</td>
      <td class="val">${esc(st.activity || '-')}</td>
    </tr>
  </table>

  <p class="closing">Demikian surat tugas ini dibuat agar digunakan semestinya.</p>

  <div class="date-company">
    <div>Jakarta, ${esc(formattedIssueDate)}</div>
    <strong>PT Bumiyasa Indonesia Energi</strong>
  </div>

  <table class="sig-table">
    <tr>
      <td>
        <div class="sig-heading">Yang Memberi Tugas</div>
        <div class="sig-name">(${esc(st.assignorName || 'Irawan Hari Putranto')})</div>
        <div class="sig-role">${esc(st.assignorPosition || 'Direktur')}</div>
      </td>
      <td>
        <div class="sig-heading">Mengetahui</div>
        <div class="sig-name">(${esc(st.approverName || 'Duhita Anggi Pinasthika')})</div>
        <div class="sig-role">${esc(st.approverPosition || 'HR Departement')}</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  function openAssignmentLetterPrintModal(st) {
    const htmlDoc = buildAssignmentLetterPrintableHtml(st);
    openPrintablePdfModal(`Pratinjau Cetak PDF — Surat Tugas (${st.assigneeName || ''})`, htmlDoc);
  }

  /* ==========================================================================
   * FORM & PRINT PDF (A4) SLIP GAJI KARYAWAN (MODUL 03)
   * ========================================================================*/
  function openPayslipFormModal(emp, existing = null) {
    if (!canAccessCompensation(emp)) {
      toast('Akses ditolak. HR Staff hanya dapat mengelola Slip Gaji karyawan Penempatan Site.', 'error');
      return;
    }
    const isEdit = Boolean(existing);
    const c = emp.compensation || {};
    const today = getTodayIso();
    const defaultPeriod = today.slice(0, 7);
    const activeLoanSum = (c.loans || [])
      .filter(l => l.status === 'Berjalan')
      .reduce((s, l) => s + (Number(l.monthlyDeduction) || 0), 0);

    const init = existing ? Object.assign({}, existing) : {
      period: defaultPeriod,
      payDate: today,
      baseSalary: Number(c.baseSalary) || 0,
      fixedAllowance: Number(c.fixedAllowance) || 0,
      variableAllowance: Number(c.variableAllowance) || 0,
      bonusCommission: Number(c.bonusCommission) || 0,
      taxAllowance: Number(c.taxAllowance) || 0,
      bpjsHealthAllowance: Number(c.bpjsHealthAllowance) || 0,
      bpjsEmploymentAllowance: Number(c.bpjsEmploymentAllowance) || 0,
      otherIncome: 0,
      pph21Deduction: Number(c.taxAllowance) || 0,
      bpjsHealthDeduction: 0,
      bpjsEmploymentDeduction: 0,
      loanDeduction: activeLoanSum,
      otherDeduction: 0,
      notes: ''
    };

    openModal({
      title: isEdit ? `Edit Slip Gaji — ${formatPeriodId(init.period)}` : 'Form Pembuatan Slip Gaji',
      subtitle: `${emp.employment.employeeCode} • ${emp.personal.fullName} (NIK: ${emp.personal.nik || '-'})`,
      bodyHtml: `
        <form id="sub-ps-form">
          <div class="form-grid-2" style="margin-bottom:6px;">
            <div class="form-group">
              <label>Periode Gaji (Bulan &amp; Tahun) <span class="req">*</span></label>
              <input type="month" name="period" required value="${esc(init.period || defaultPeriod)}" />
            </div>
            <div class="form-group">
              <label>Tanggal Pembayaran <span class="req">*</span></label>
              <input type="date" name="payDate" required value="${esc(init.payDate || today)}" />
            </div>
          </div>

          <div class="form-section-title">A. Pendapatan (Earnings)</div>
          <div class="form-grid-2">
            <div class="form-group"><label>Gaji Pokok (Rp)</label><input type="number" class="ps-earn" name="baseSalary" min="0" step="1" value="${esc(init.baseSalary || 0)}" /></div>
            <div class="form-group"><label>Tunjangan Tetap (Rp)</label><input type="number" class="ps-earn" name="fixedAllowance" min="0" step="1" value="${esc(init.fixedAllowance || 0)}" /></div>
            <div class="form-group"><label>Tunjangan Tidak Tetap (Rp)</label><input type="number" class="ps-earn" name="variableAllowance" min="0" step="1" value="${esc(init.variableAllowance || 0)}" /></div>
            <div class="form-group"><label>Bonus / Komisi / Lembur (Rp)</label><input type="number" class="ps-earn" name="bonusCommission" min="0" step="1" value="${esc(init.bonusCommission || 0)}" /></div>
            <div class="form-group"><label>Tunjangan Pajak (Rp)</label><input type="number" class="ps-earn" name="taxAllowance" min="0" step="1" value="${esc(init.taxAllowance || 0)}" /></div>
            <div class="form-group"><label>Tunjangan BPJS Kesehatan (Rp)</label><input type="number" class="ps-earn" name="bpjsHealthAllowance" min="0" step="1" value="${esc(init.bpjsHealthAllowance || 0)}" /></div>
            <div class="form-group"><label>Tunjangan BPJS Ketenagakerjaan (Rp)</label><input type="number" class="ps-earn" name="bpjsEmploymentAllowance" min="0" step="1" value="${esc(init.bpjsEmploymentAllowance || 0)}" /></div>
            <div class="form-group"><label>Pendapatan Lainnya (Rp)</label><input type="number" class="ps-earn" name="otherIncome" min="0" step="1" value="${esc(init.otherIncome || 0)}" /></div>
          </div>

          <div class="form-section-title">B. Potongan (Deductions)</div>
          <div class="form-grid-2">
            <div class="form-group"><label>Potongan Pajak PPh 21 (Rp)</label><input type="number" class="ps-ded" name="pph21Deduction" min="0" step="1" value="${esc(init.pph21Deduction || 0)}" /></div>
            <div class="form-group"><label>Potongan BPJS Kesehatan (Rp)</label><input type="number" class="ps-ded" name="bpjsHealthDeduction" min="0" step="1" value="${esc(init.bpjsHealthDeduction || 0)}" /></div>
            <div class="form-group"><label>Potongan BPJS Ketenagakerjaan (Rp)</label><input type="number" class="ps-ded" name="bpjsEmploymentDeduction" min="0" step="1" value="${esc(init.bpjsEmploymentDeduction || 0)}" /></div>
            <div class="form-group"><label>Potongan Pinjaman / Kasbon (Rp)</label><input type="number" class="ps-ded" name="loanDeduction" min="0" step="1" value="${esc(init.loanDeduction || 0)}" /></div>
            <div class="form-group"><label>Potongan Lainnya (Rp)</label><input type="number" class="ps-ded" name="otherDeduction" min="0" step="1" value="${esc(init.otherDeduction || 0)}" /></div>
          </div>

          <div style="background:#eff6ec;border:1px solid #c4deb9;padding:13px 15px;border-radius:12px;margin:10px 0 14px;">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;color:#435370;margin-bottom:4px;">
              <span>Total Pendapatan (Gross)</span>
              <strong id="ps-sum-earn">Rp 0</strong>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;color:#c93434;padding-bottom:8px;margin-bottom:8px;border-bottom:1px dashed #b5d5a7;">
              <span>Total Potongan</span>
              <strong id="ps-sum-ded">Rp 0</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#4f813c;">Take Home Pay (Gaji Bersih Diterima)</span>
              <span style="font-size:22px;font-weight:800;color:#233d7e;" id="ps-sum-thp">Rp 0</span>
            </div>
          </div>

          <div class="form-group">
            <label>Catatan Slip Gaji (Opsional)</label>
            <textarea name="notes" rows="2" placeholder="Catatan tambahan penggajian...">${esc(init.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-close-modal>Batal</button>
        <button type="button" class="btn btn-outline" id="btn-save-ps-only">${isEdit ? 'Simpan Perubahan' : 'Simpan Slip Gaji'}</button>
        <button type="button" class="btn btn-primary" id="btn-save-ps-print">🖨️ Simpan &amp; Print PDF</button>
      `,
      size: 'modal-lg'
    });

    const recalcPs = () => {
      const earn = $$('.ps-earn').reduce((s, el) => s + Math.max(0, Number(el.value || 0)), 0);
      const ded = $$('.ps-ded').reduce((s, el) => s + Math.max(0, Number(el.value || 0)), 0);
      const thp = Math.max(0, earn - ded);
      $('#ps-sum-earn').textContent = formatRupiah(earn);
      $('#ps-sum-ded').textContent = formatRupiah(ded);
      $('#ps-sum-thp').textContent = formatRupiah(thp);
      return { earn, ded, thp };
    };
    $$('.ps-earn, .ps-ded').forEach(el => el.addEventListener('input', recalcPs));
    recalcPs();

    const submitPs = async (openPrintAfter) => {
      const form = $('#sub-ps-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const { earn, ded, thp } = recalcPs();
      const record = {
        id: existing ? existing.id : undefined,
        employeeId: emp.id,
        nik: (emp.personal && emp.personal.nik) || '',
        period: fd.get('period'),
        payDate: fd.get('payDate'),
        baseSalary: Number(fd.get('baseSalary') || 0),
        fixedAllowance: Number(fd.get('fixedAllowance') || 0),
        variableAllowance: Number(fd.get('variableAllowance') || 0),
        bonusCommission: Number(fd.get('bonusCommission') || 0),
        taxAllowance: Number(fd.get('taxAllowance') || 0),
        bpjsHealthAllowance: Number(fd.get('bpjsHealthAllowance') || 0),
        bpjsEmploymentAllowance: Number(fd.get('bpjsEmploymentAllowance') || 0),
        otherIncome: Number(fd.get('otherIncome') || 0),
        pph21Deduction: Number(fd.get('pph21Deduction') || 0),
        bpjsHealthDeduction: Number(fd.get('bpjsHealthDeduction') || 0),
        bpjsEmploymentDeduction: Number(fd.get('bpjsEmploymentDeduction') || 0),
        loanDeduction: Number(fd.get('loanDeduction') || 0),
        otherDeduction: Number(fd.get('otherDeduction') || 0),
        totalEarnings: earn,
        totalDeductions: ded,
        takeHomePay: thp,
        notes: fd.get('notes'),
        source: (existing && existing.source) || 'Manual'
      };

      setLoading(true, isEdit ? 'Memperbarui Slip Gaji...' : 'Menyimpan Slip Gaji...');
      try {
        const saved = await window.HRStorage.saveSubRecord('payslips', record);
        state.profileSubTab3 = 'payslips';
        closeModal();
        toast(isEdit ? 'Slip Gaji berhasil diperbarui.' : 'Slip Gaji berhasil disimpan!', 'success');
        await refreshAllData(true);
        if (openPrintAfter) openPayslipPrintModal(emp, saved || record);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    };

    $('#btn-save-ps-only').addEventListener('click', () => submitPs(false));
    $('#btn-save-ps-print').addEventListener('click', () => submitPs(true));
  }

  function buildPayslipPrintableHtml(emp, ps) {
    const p = (emp && emp.personal) || {};
    const em = (emp && emp.employment) || {};
    const c = (emp && emp.compensation) || {};
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;

    const earningsItems = [
      ['Gaji Pokok', ps.baseSalary],
      ['Tunjangan Tetap', ps.fixedAllowance],
      ['Tunjangan Tidak Tetap', ps.variableAllowance],
      ['Bonus / Komisi / Lembur', ps.bonusCommission],
      ['Tunjangan Pajak', ps.taxAllowance],
      ['Tunjangan BPJS Kesehatan', ps.bpjsHealthAllowance],
      ['Tunjangan BPJS Ketenagakerjaan', ps.bpjsEmploymentAllowance],
      ['Pendapatan Lainnya', ps.otherIncome]
    ];
    const deductionItems = [
      ['Potongan Pajak PPh 21', ps.pph21Deduction],
      ['Potongan BPJS Kesehatan', ps.bpjsHealthDeduction],
      ['Potongan BPJS Ketenagakerjaan', ps.bpjsEmploymentDeduction],
      ['Potongan Pinjaman / Kasbon', ps.loanDeduction],
      ['Potongan Lainnya', ps.otherDeduction]
    ];

    const totalEarn = Number(ps.totalEarnings) || earningsItems.reduce((s, x) => s + (Number(x[1]) || 0), 0);
    const totalDed = Number(ps.totalDeductions) || deductionItems.reduce((s, x) => s + (Number(x[1]) || 0), 0);
    const thp = ps.takeHomePay !== undefined ? Number(ps.takeHomePay) : Math.max(0, totalEarn - totalDed);

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Slip_Gaji_${esc(ps.period || '')}_${esc(p.fullName || '')}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 16mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #142240; margin: 0; font-size: 12px; line-height: 1.5; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 3px solid #233d7e; position: relative; }
    .header::after { content: ''; position: absolute; left: 0; bottom: -6px; width: 34%; height: 3px; background: #669B51; }
    .header img { height: 44px; object-fit: contain; }
    .header-title { text-align: right; }
    .header-title h1 { margin: 0; font-size: 18px; color: #233d7e; letter-spacing: 0.04em; }
    .header-title p { margin: 2px 0 0; font-size: 11px; color: #435370; }
    .conf-badge { display: inline-block; margin-top: 4px; padding: 2px 8px; border-radius: 4px; background: #fef2f2; color: #c93434; font-weight: 800; font-size: 10px; letter-spacing: 0.06em; border: 1px solid #fecaca; }
    .meta-bar { margin: 15px 0 12px; display: flex; justify-content: space-between; background: #f3f6fb; padding: 9px 14px; border-radius: 8px; border-left: 4px solid #669B51; font-size: 12px; }
    table.info { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    table.info td { padding: 4.5px 8px; border-bottom: 1px solid #edf1fa; }
    table.info td.lbl { width: 20%; color: #546480; font-weight: 600; }
    table.info td.val { width: 30%; font-weight: 600; color: #142240; }
    .split-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 8px; }
    .panel { border: 1px solid #dfe6f2; border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
    .panel-head { padding: 8px 12px; font-weight: 800; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #fff; }
    .panel-head.earn { background: #233d7e; }
    .panel-head.ded { background: #4b7a44; }
    table.comp { width: 100%; border-collapse: collapse; flex: 1; }
    table.comp td { padding: 6.5px 12px; border-bottom: 1px solid #edf1fa; }
    table.comp td.amt { text-align: right; font-weight: 600; white-space: nowrap; }
    table.comp tr.sub-row td { background: #f3f6fb; font-weight: 800; border-top: 1.5px solid #c5d2ee; border-bottom: none; color: #233d7e; }
    .thp-box { margin-top: 16px; background: linear-gradient(120deg, #233d7e 0%, #2e5b73 60%, #669B51 100%); color: #fff; border-radius: 12px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .thp-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.9; font-weight: 700; }
    .thp-terbilang { font-size: 11.5px; font-style: italic; opacity: 0.92; margin-top: 3px; }
    .thp-amount { font-size: 23px; font-weight: 800; white-space: nowrap; }
    .notes-box { margin-top: 12px; background: #fafcff; border: 1px solid #dfe6f2; border-radius: 8px; padding: 9px 12px; font-size: 11.5px; color: #435370; }
    .foot-note { margin-top: 20px; font-size: 10.5px; color: #64748b; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="header-title">
      <h1>SLIP GAJI KARYAWAN</h1>
      <p>PT Bumiyasa Indonesia Energi &bull; Divisi Human Resources</p>
      <span class="conf-badge">PRIVATE &amp; CONFIDENTIAL</span>
    </div>
  </div>

  <div class="meta-bar">
    <div><strong>Periode Penggajian:</strong> ${esc(formatPeriodId(ps.period))}</div>
    <div><strong>Tanggal Pembayaran:</strong> ${formatDateLongId(ps.payDate)}</div>
  </div>

  <table class="info">
    <tr>
      <td class="lbl">Nama Lengkap</td><td class="val">${esc(p.fullName || '-')}</td>
      <td class="lbl">NIP</td><td class="val">${esc(em.employeeCode || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">NIK / KTP</td><td class="val">${esc(p.nik || ps.nik || '-')}</td>
      <td class="lbl">NPWP</td><td class="val">${esc(p.npwp || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Jabatan / Posisi</td><td class="val">${esc(em.position || '-')}</td>
      <td class="lbl">Departemen / Divisi</td><td class="val">${esc(em.department || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Penempatan / Site</td><td class="val">${esc(getEmployeePlacement(emp))} &bull; ${esc(em.branch || '-')}</td>
      <td class="lbl">Status PTKP</td><td class="val">${esc(c.ptkpStatus || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Rekening Penggajian</td><td class="val" colspan="3">${esc(c.bankName || '-')} &bull; ${esc(c.bankAccountNumber || '-')} ${c.bankAccountHolder ? '(a.n. ' + esc(c.bankAccountHolder) + ')' : ''}</td>
    </tr>
  </table>

  <div class="split-grid">
    <div class="panel">
      <div class="panel-head earn">A. Pendapatan (Earnings)</div>
      <table class="comp">
        <tbody>
          ${earningsItems.map(([lbl, val]) => `<tr><td>${esc(lbl)}</td><td class="amt">${formatRupiah(val)}</td></tr>`).join('')}
          <tr class="sub-row"><td>Total Pendapatan</td><td class="amt">${formatRupiah(totalEarn)}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="panel">
      <div class="panel-head ded">B. Potongan (Deductions)</div>
      <table class="comp">
        <tbody>
          ${deductionItems.map(([lbl, val]) => `<tr><td>${esc(lbl)}</td><td class="amt">${formatRupiah(val)}</td></tr>`).join('')}
          <tr class="sub-row"><td>Total Potongan</td><td class="amt">${formatRupiah(totalDed)}</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="thp-box">
    <div>
      <div class="thp-label">Take Home Pay (Gaji Bersih Diterima)</div>
      <div class="thp-terbilang">Terbilang: ${esc(numberToTerbilang(thp))}</div>
    </div>
    <div class="thp-amount">${formatRupiah(thp)}</div>
  </div>

  ${ps.notes ? `<div class="notes-box"><strong>Catatan:</strong> ${esc(ps.notes)}</div>` : ''}

  <div class="foot-note">Slip gaji ini merupakan dokumen resmi yang diterbitkan oleh perusahaan dan dinyatakan sah tanpa memerlukan tanda tangan pejabat berwenang. Keabsahan dokumen ini dapat diverifikasi berdasarkan data administrasi penggajian perusahaan.</div>
</body>
</html>`;
  }

  function openPayslipPrintModal(emp, ps) {
    const htmlDoc = buildPayslipPrintableHtml(emp, ps);
    openPrintablePdfModal(`Pratinjau Cetak PDF — Slip Gaji ${formatPeriodId(ps.period)} (${(emp && emp.personal && emp.personal.fullName) || ''})`, htmlDoc);
  }

  function exportPayslipsCsv(emp) {
    const list = emp ? (state.data.payslips || []).filter(p => p.employeeId === emp.id) : (state.data.payslips || []);
    if (!list.length) return toast('Belum ada data Slip Gaji untuk diunduh.', 'info');
    const headers = ['NIP', 'NIK', 'Nama Karyawan', 'Departemen', 'Penempatan', 'Periode', 'Tanggal Bayar', 'Gaji Pokok', 'Tunjangan Tetap', 'Tunjangan Tidak Tetap', 'Bonus/Komisi', 'Tunjangan Pajak', 'Tunjangan BPJS Kesehatan', 'Tunjangan BPJS Ketenagakerjaan', 'Pendapatan Lainnya', 'Total Pendapatan', 'Potongan PPh21', 'Potongan BPJS Kesehatan', 'Potongan BPJS Ketenagakerjaan', 'Potongan Pinjaman/Kasbon', 'Potongan Lainnya', 'Total Potongan', 'Take Home Pay', 'Sumber', 'Catatan'];
    const rows = list.map(ps => {
      const e = (state.data.employees || []).find(x => x.id === ps.employeeId);
      const m = findEmployeeMeta(ps.employeeId);
      return [
        m.code, (e && e.personal && e.personal.nik) || ps.nik || '', m.name, m.dept, e ? getEmployeePlacement(e) : '-',
        ps.period, ps.payDate, ps.baseSalary, ps.fixedAllowance, ps.variableAllowance, ps.bonusCommission,
        ps.taxAllowance || 0, ps.bpjsHealthAllowance || 0, ps.bpjsEmploymentAllowance || 0, ps.otherIncome || 0, ps.totalEarnings,
        ps.pph21Deduction || 0, ps.bpjsHealthDeduction || 0, ps.bpjsEmploymentDeduction || 0, ps.loanDeduction || 0, ps.otherDeduction || 0,
        ps.totalDeductions, ps.takeHomePay, ps.source || 'Manual', ps.notes || ''
      ];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Slip_Gaji_${suffix}_${getTodayIso()}.csv`, 'File CSV Slip Gaji berhasil diunduh.');
  }

  function downloadBulkPayslipTemplateCsv() {
    const period = getTodayIso().slice(0, 7);
    const payDate = getTodayIso();
    const headers = [
      'NIK', 'Nama_Karyawan', 'Periode', 'Tanggal_Bayar',
      'Gaji_Pokok', 'Tunjangan_Tetap', 'Tunjangan_Tidak_Tetap', 'Bonus_Komisi',
      'Tunjangan_Pajak', 'Tunjangan_BPJS_Kesehatan', 'Tunjangan_BPJS_Ketenagakerjaan', 'Pendapatan_Lainnya',
      'Potongan_PPh21', 'Potongan_BPJS_Kesehatan', 'Potongan_BPJS_Ketenagakerjaan', 'Potongan_Pinjaman_Kasbon', 'Potongan_Lainnya', 'Catatan'
    ];
    const eligibleEmps = (state.data.employees || []).filter(e => canAccessCompensation(e));
    const rows = eligibleEmps.map(e => {
      const c = e.compensation || {};
      const activeLoan = (c.loans || []).filter(l => l.status === 'Berjalan').reduce((s, l) => s + (Number(l.monthlyDeduction) || 0), 0);
      return [
        (e.personal && e.personal.nik) || '',
        (e.personal && e.personal.fullName) || '',
        period,
        payDate,
        Number(c.baseSalary) || 0,
        Number(c.fixedAllowance) || 0,
        Number(c.variableAllowance) || 0,
        Number(c.bonusCommission) || 0,
        Number(c.taxAllowance) || 0,
        Number(c.bpjsHealthAllowance) || 0,
        Number(c.bpjsEmploymentAllowance) || 0,
        0,
        Number(c.taxAllowance) || 0,
        0,
        0,
        activeLoan,
        0,
        `Slip gaji ${formatPeriodId(period)}`
      ];
    });
    downloadCsvFile(headers, rows, `Template_Bulk_Upload_Slip_Gaji_${period}.csv`, 'Template CSV Bulk Upload Slip Gaji berhasil diunduh!');
  }

  function parseBulkPayslipCsv(rawText) {
    const table = parseCsvText(rawText);
    if (table.length < 2) {
      throw new Error('File CSV kosong atau tidak memiliki baris data di bawah header.');
    }
    const normHead = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const headers = table[0].map(normHead);

    const colIndex = aliases => {
      for (const a of aliases) {
        const idx = headers.findIndex(h => h === a || h.includes(a));
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const idxNik = colIndex(['nik', 'nikktp', 'noktp']);
    if (idxNik === -1) {
      throw new Error('Kolom "NIK" tidak ditemukan pada header CSV. Gunakan template CSV yang disediakan.');
    }
    const idxPeriod = colIndex(['periode', 'period', 'bulan']);
    const idxPayDate = colIndex(['tanggalbayar', 'tglbayar', 'paydate']);
    const idxBase = colIndex(['gajipokok', 'basesalary']);
    const idxFixed = colIndex(['tunjangantetap', 'fixedallowance']);
    const idxVar = colIndex(['tunjangantidaktetap', 'variableallowance']);
    const idxBonus = colIndex(['bonuskomisi', 'bonus', 'komisi']);
    const idxTaxA = colIndex(['tunjanganpajak', 'taxallowance']);
    const idxBpjsKesA = colIndex(['tunjanganbpjskesehatan', 'bpjshealthallowance']);
    const idxBpjsTkA = colIndex(['tunjanganbpjsketenagakerjaan', 'bpjsemploymentallowance']);
    const idxOtherIn = colIndex(['pendapatanlainnya', 'otherincome']);
    const idxPph = colIndex(['potonganpph21', 'pph21', 'potonganpajak']);
    const idxBpjsKesD = colIndex(['potonganbpjskesehatan', 'bpjshealthdeduction']);
    const idxBpjsTkD = colIndex(['potonganbpjsketenagakerjaan', 'bpjsemploymentdeduction']);
    const idxLoan = colIndex(['potonganpinjaman', 'kasbon', 'loandeduction']);
    const idxOtherDed = colIndex(['potonganlainnya', 'otherdeduction']);
    const idxNotes = colIndex(['catatan', 'notes', 'keterangan']);

    const empByNik = new Map();
    (state.data.employees || []).forEach(e => {
      const k = normalizeNik(e.personal && e.personal.nik);
      if (k) empByNik.set(k, e);
    });

    const today = getTodayIso();
    const defaultPeriod = today.slice(0, 7);
    const getCell = (row, idx) => (idx >= 0 && idx < row.length) ? row[idx] : '';

    return table.slice(1).map((r, lineNo) => {
      const nik = normalizeNik(getCell(r, idxNik));
      const matchedEmp = nik ? empByNik.get(nik) : null;
      const period = String(getCell(r, idxPeriod) || defaultPeriod).trim().slice(0, 7) || defaultPeriod;
      const payDate = String(getCell(r, idxPayDate) || today).trim() || today;

      const baseSalary = parseRupiahInput(getCell(r, idxBase));
      const fixedAllowance = parseRupiahInput(getCell(r, idxFixed));
      const variableAllowance = parseRupiahInput(getCell(r, idxVar));
      const bonusCommission = parseRupiahInput(getCell(r, idxBonus));
      const taxAllowance = parseRupiahInput(getCell(r, idxTaxA));
      const bpjsHealthAllowance = parseRupiahInput(getCell(r, idxBpjsKesA));
      const bpjsEmploymentAllowance = parseRupiahInput(getCell(r, idxBpjsTkA));
      const otherIncome = parseRupiahInput(getCell(r, idxOtherIn));

      const pph21Deduction = parseRupiahInput(getCell(r, idxPph));
      const bpjsHealthDeduction = parseRupiahInput(getCell(r, idxBpjsKesD));
      const bpjsEmploymentDeduction = parseRupiahInput(getCell(r, idxBpjsTkD));
      const loanDeduction = parseRupiahInput(getCell(r, idxLoan));
      const otherDeduction = parseRupiahInput(getCell(r, idxOtherDed));

      const totalEarnings = baseSalary + fixedAllowance + variableAllowance + bonusCommission + taxAllowance + bpjsHealthAllowance + bpjsEmploymentAllowance + otherIncome;
      const totalDeductions = pph21Deduction + bpjsHealthDeduction + bpjsEmploymentDeduction + loanDeduction + otherDeduction;
      const takeHomePay = Math.max(0, totalEarnings - totalDeductions);

      let matchStatus = 'ready';
      let matchMessage = 'Cocok NIK — Siap didistribusikan';
      if (!matchedEmp) {
        matchStatus = 'not_found';
        matchMessage = 'NIK tidak ditemukan di Database Karyawan';
      } else if (!canAccessCompensation(matchedEmp)) {
        matchStatus = 'restricted';
        matchMessage = 'Dilewati — Karyawan Head Office (Khusus Admin)';
      }

      return {
        rowNum: lineNo + 2,
        nik,
        matchStatus,
        matchMessage,
        employeeId: matchedEmp ? matchedEmp.id : '',
        employeeName: matchedEmp ? matchedEmp.personal.fullName : '-',
        employeeCode: matchedEmp ? matchedEmp.employment.employeeCode : '-',
        placement: matchedEmp ? getEmployeePlacement(matchedEmp) : '-',
        record: {
          employeeId: matchedEmp ? matchedEmp.id : '',
          nik,
          period,
          payDate,
          baseSalary,
          fixedAllowance,
          variableAllowance,
          bonusCommission,
          taxAllowance,
          bpjsHealthAllowance,
          bpjsEmploymentAllowance,
          otherIncome,
          pph21Deduction,
          bpjsHealthDeduction,
          bpjsEmploymentDeduction,
          loanDeduction,
          otherDeduction,
          totalEarnings,
          totalDeductions,
          takeHomePay,
          notes: getCell(r, idxNotes) || `Bulk upload periode ${formatPeriodId(period)}`,
          source: 'Bulk Upload'
        }
      };
    });
  }

  /* ==========================================================================
   * 4. DOCUMENTS EXPLORER VIEW (GOOGLE DRIVE ARCHIVE)
   * ========================================================================*/
  function renderDocumentsExplorer() {
    const files = state.data.files || [];
    const categories = Array.from(new Set(files.map(f => f.category).filter(Boolean)));
    const q = state.docSearch.trim().toLowerCase();

    const filtered = files.filter(f => {
      const hay = `${f.fileName || ''} ${f.employeeName || ''} ${f.category || ''} ${f.uploadedBy || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (state.docCategory && f.category !== state.docCategory) return false;
      return true;
    });

    const driveRootUrl = state.data.meta && state.data.meta.driveFolderUrl;

    $('#main-content').innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>Arsip Dokumen Karyawan (${filtered.length} file)</h3>
            <p>${window.HRStorage.isOnlineMode() ? 'Seluruh file tersimpan terstruktur per folder karyawan di Google Drive.' : 'Mode Demo Lokal — file disimpan sementara di browser (IndexedDB). Hubungkan Google Apps Script agar tersimpan ke Google Drive.'}</p>
          </div>
          ${driveRootUrl ? `<a href="${esc(driveRootUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">Buka Folder Utama Google Drive</a>` : ''}
        </div>
        <div class="card-body">
          <div class="filter-bar">
            <div class="search-box">
              <span class="search-icon">🔍</span>
              <input type="text" id="doc-search-input" value="${esc(state.docSearch)}" placeholder="Cari nama file, nama karyawan, atau pengunggah..." />
            </div>
            <select id="doc-filter-cat">${renderSelectOptions(categories, state.docCategory, 'Semua Kategori Folder')}</select>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Nama File</th><th>Karyawan</th><th>Kategori Folder</th><th>Ukuran</th><th>Diunggah Oleh</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map(f => `
                  <tr>
                    <td>
                      <strong>${esc(f.fileName)}</strong>
                      <div style="font-size:11.5px;color:#64748b;">${esc(f.mimeType || 'Dokumen')}</div>
                    </td>
                    <td>${esc(f.employeeName || '-')}</td>
                    <td><span class="badge badge-teal">${esc(f.category || 'Umum')}</span></td>
                    <td>${formatBytes(f.sizeBytes)}</td>
                    <td>
                      <div>${esc(f.uploadedBy || '-')}</div>
                      <div style="font-size:11.5px;color:#64748b;">${formatDate(f.uploadedAt)}</div>
                    </td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-outline btn-xs btn-preview-attachment" data-att="${esc(JSON.stringify(f))}">Pratinjau</button>
                        ${f.webViewLink ? `<a href="${esc(f.webViewLink)}" target="_blank" rel="noopener" class="btn btn-success btn-xs">Drive</a>` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="6"><div class="empty-state"><strong>Belum ada dokumen terunggah</strong>Unggah Foto Profil, KTP, KK, SK, Surat Dokter, SPL, KPI, SP, atau Sertifikat dari profil karyawan.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $('#doc-search-input').addEventListener('input', e => {
      state.docSearch = e.target.value;
      renderDocumentsExplorer();
      const inp = $('#doc-search-input');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    $('#doc-filter-cat').addEventListener('change', e => {
      state.docCategory = e.target.value;
      renderDocumentsExplorer();
    });
    bindAttachmentPreviewButtons();
  }

  /* ==========================================================================
   * 4C. MENU UTAMA: REKAP LEMBUR (RENCANA KEGIATAN, PERSONIL, RUMUS & PERSETUJUAN)
   * ========================================================================*/
  function generateOvertimeRecapNumber(dateStr) {
    const ref = dateStr || getTodayIso();
    const parts = String(ref).split('-');
    const year = parts[0] || String(new Date().getFullYear());
    const month = parts[1] || String(new Date().getMonth() + 1).padStart(2, '0');
    const suffix = `/PJL/${month}/${year}`;
    const existingCount = (state.data.overtimeRecaps || []).filter(r => String(r.recapNumber || '').endsWith(suffix)).length;
    const seq = String(existingCount + 1).padStart(3, '0');
    return `${seq}${suffix}`;
  }

  /**
   * Rumus perhitungan Total Jam Lembur & Total Biaya Lemburan berdasarkan Jenis Kegiatan:
   * 1. Overtime           : Total Jam = (1 * 1.5) + (2 * (Jam Lembur - 1)) | Biaya = (1/173 * UMP) * Total Jam
   * 2. Penggantian        : Total Jam = (1 * 1.5) + (1 * (Jam Lembur - 1)) | Biaya = (1/173 * UMP) * Total Jam
   * 3. Kelebihan Jam Kerja: Biaya = (Jam Lembur / 8) * Rp 100.000
   */
  function calcOvertimeFormula(activityType, rawHours, ump) {
    const h = Math.max(0, Number(rawHours) || 0);
    const u = Math.max(0, Number(ump) || 0);
    const perHour = u > 0 ? (u / 173) : 0;
    const typeNorm = String(activityType || '').trim().toLowerCase();

    let totalHours = 0;
    let totalCost = 0;
    let formulaLabel = '';

    if (typeNorm.includes('overtime')) {
      totalHours = h <= 0 ? 0 : (h <= 1 ? h * 1.5 : (1 * 1.5) + (2 * (h - 1)));
      totalCost = Math.round(perHour * totalHours);
      formulaLabel = '(1 × 1,5) + (2 × (Jam − 1)) × (1/173 × UMP)';
    } else if (typeNorm.includes('kelebihan')) {
      totalHours = h;
      totalCost = Math.round((h / 8) * 100000);
      formulaLabel = '(Jam Lembur / 8) × Rp 100.000';
    } else {
      // Penggantian (atau jenis kegiatan custom lainnya)
      totalHours = h <= 0 ? 0 : (h <= 1 ? h * 1.5 : (1 * 1.5) + (1 * (h - 1)));
      totalCost = Math.round(perHour * totalHours);
      formulaLabel = '(1 × 1,5) + (1 × (Jam − 1)) × (1/173 × UMP)';
    }

    return {
      rawHours: h,
      totalHours: Math.round(totalHours * 100) / 100,
      ump: u,
      perHour: Math.round(perHour),
      perHourExact: perHour,
      totalCost,
      formulaLabel
    };
  }

  function renderOvertimeRecapPage() {
    const allRecaps = state.data.overtimeRecaps || [];
    const branches = getMasterList('branches');
    const actTypes = getMasterList('overtimeActivityTypes');
    const q = state.recapSearch.trim().toLowerCase();

    const filtered = allRecaps.filter(r => {
      if (state.recapFilterBranch && r.branch !== state.recapFilterBranch) return false;
      if (state.recapFilterActivity && r.activityType !== state.recapFilterActivity) return false;
      if (q) {
        const names = (r.personnel || []).map(p => `${p.employeeName} ${p.nip}`).join(' ');
        const hay = `${r.recapNumber} ${r.branch} ${r.activityType} ${r.description} ${names}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const totalDocs = allRecaps.length;
    const totalPersonnel = allRecaps.reduce((s, r) => s + ((r.personnel && r.personnel.length) || 0), 0);
    const totalRawHours = allRecaps.reduce((s, r) => s + (r.personnel || []).reduce((ps, p) => ps + (Number(p.hours) || 0), 0), 0);
    const grandTotalCost = allRecaps.reduce((s, r) => s + (Number(r.grandTotalCost) || 0), 0);

    $('#main-content').innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card kpi-navy">
          <div>
            <div class="kpi-label">Total Rekap Lembur</div>
            <div class="kpi-value">${totalDocs}</div>
            <div class="kpi-sub">Dokumen PJL tercatat</div>
          </div>
          <div class="kpi-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
        </div>
        <div class="kpi-card kpi-green">
          <div>
            <div class="kpi-label">Total Personil Ditugaskan</div>
            <div class="kpi-value">${totalPersonnel}</div>
            <div class="kpi-sub">Total baris penugasan lembur</div>
          </div>
          <div class="kpi-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div>
        </div>
        <div class="kpi-card kpi-teal">
          <div>
            <div class="kpi-label">Akumulasi Jam Lembur</div>
            <div class="kpi-value">${Math.round(totalRawHours * 10) / 10}</div>
            <div class="kpi-sub">Total jam lembur mentah</div>
          </div>
          <div class="kpi-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
        </div>
        <div class="kpi-card kpi-forest">
          <div>
            <div class="kpi-label">Total Biaya Lemburan</div>
            <div class="kpi-value" style="font-size:21px;margin-top:8px;">${formatRupiah(grandTotalCost)}</div>
            <div class="kpi-sub">Seluruh rekap lembur</div>
          </div>
          <div class="kpi-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Daftar Rekap Lembur (${filtered.length} dari ${allRecaps.length})</h3>
            <p>Perhitungan otomatis sesuai rumus Jenis Kegiatan (Penggantian, Overtime, Kelebihan Jam Kerja)</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btn-export-recap-csv">⬇ Download CSV</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-add-overtime-recap">+ Buat Rekap Lembur</button>
          </div>
        </div>
        <div class="card-body">
          <div class="filter-bar">
            <div class="search-box">
              <span class="search-icon">🔍</span>
              <input type="text" id="recap-search-input" value="${esc(state.recapSearch)}" placeholder="Cari nomor PJL, uraian kegiatan, atau nama personil..." />
            </div>
            <select id="recap-filter-branch">${renderSelectOptions(branches, state.recapFilterBranch, 'Semua Perusahaan / Site')}</select>
            <select id="recap-filter-act">${renderSelectOptions(actTypes, state.recapFilterActivity, 'Semua Jenis Kegiatan')}</select>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Nomor Rekap &amp; Tanggal</th>
                  <th>Perusahaan / Site</th>
                  <th>Jenis Kegiatan</th>
                  <th>Uraian Kegiatan</th>
                  <th>Personil</th>
                  <th>Total Biaya Lemburan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map(r => `
                  <tr>
                    <td>
                      <strong>${esc(r.recapNumber || '-')}</strong>
                      <div style="font-size:12px;color:#64748b;">${formatDate(r.startDate)} &ndash; ${formatDate(r.endDate)}</div>
                    </td>
                    <td>${esc(r.branch || '-')}</td>
                    <td><span class="badge ${String(r.activityType).includes('Penggantian') ? 'badge-blue' : (String(r.activityType).includes('Kelebihan') ? 'badge-amber' : 'badge-teal')}">${esc(r.activityType || '-')}</span></td>
                    <td style="max-width:230px;">${esc(r.description || '-')}</td>
                    <td>
                      <strong>${(r.personnel || []).length} orang</strong>
                      <div style="font-size:11.5px;color:#64748b;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc((r.personnel || []).map(p => p.employeeName).join(', '))}</div>
                    </td>
                    <td><strong style="color:#233d7e;">${formatRupiah(r.grandTotalCost)}</strong></td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs btn-edit-recap" data-id="${esc(r.id)}">Edit</button>
                        <button type="button" class="btn btn-success btn-xs btn-print-recap" data-id="${esc(r.id)}">Print PDF</button>
                        <button type="button" class="btn btn-danger-soft btn-xs btn-del-recap" data-id="${esc(r.id)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="7"><div class="empty-state"><strong>Belum ada Rekap Lembur</strong>Klik "+ Buat Rekap Lembur" untuk membuat rencana kegiatan, penugasan personil, dan perhitungan biaya lemburan otomatis.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $('#recap-search-input').addEventListener('input', e => {
      state.recapSearch = e.target.value;
      renderOvertimeRecapPage();
      const inp = $('#recap-search-input');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    $('#recap-filter-branch').addEventListener('change', e => { state.recapFilterBranch = e.target.value; renderOvertimeRecapPage(); });
    $('#recap-filter-act').addEventListener('change', e => { state.recapFilterActivity = e.target.value; renderOvertimeRecapPage(); });
    $('#btn-add-overtime-recap').addEventListener('click', () => openOvertimeRecapFormModal(null));
    $('#btn-export-recap-csv').addEventListener('click', exportOvertimeRecapsCsv);

    $$('.btn-edit-recap').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = allRecaps.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openOvertimeRecapFormModal(rec);
      });
    });
    $$('.btn-print-recap').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = allRecaps.find(x => x.id === btn.getAttribute('data-id'));
        if (rec) openOvertimeRecapPrintModal(rec);
      });
    });
    $$('.btn-del-recap').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Hapus dokumen Rekap Lembur ini?')) return;
        setLoading(true, 'Menghapus Rekap Lembur...');
        try {
          await window.HRStorage.deleteSubRecord('overtimeRecaps', btn.getAttribute('data-id'));
          toast('Rekap Lembur berhasil dihapus.', 'success');
          await refreshAllData(true);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    });
  }

  function openOvertimeRecapFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const today = getTodayIso();
    const branches = getMasterList('branches');
    const actTypes = getMasterList('overtimeActivityTypes');
    const allEmps = (state.data.employees || [])
      .filter(e => e.personal && e.personal.fullName)
      .sort((a, b) => a.personal.fullName.localeCompare(b.personal.fullName, 'id'));

    const findEmpByIdOrName = (idOrName) =>
      allEmps.find(e => e.id === idOrName || e.personal.fullName === idOrName) || null;

    const createBlankPersonRow = (defaultDate) => ({
      employeeId: '',
      employeeName: '',
      position: '',
      nip: '',
      placement: '',
      overtimeDates: defaultDate ? [defaultDate] : [today],
      hours: 0,
      totalHours: 0,
      ump: 0,
      perHour: 0,
      totalCost: 0
    });

    const draft = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: undefined,
      recapNumber: generateOvertimeRecapNumber(today),
      branch: branches[0] || '',
      startDate: today,
      endDate: today,
      activityType: actTypes[0] || 'Penggantian',
      description: '',
      personnel: [createBlankPersonRow(today)],
      createdByName: allEmps[0] ? allEmps[0].personal.fullName : '',
      createdByPosition: allEmps[0] ? ((allEmps[0].employment && allEmps[0].employment.position) || '') : '',
      knownByName: allEmps[1] ? allEmps[1].personal.fullName : (allEmps[0] ? allEmps[0].personal.fullName : ''),
      knownByPosition: allEmps[1] ? ((allEmps[1].employment && allEmps[1].employment.position) || '') : '',
      verifiedByName: allEmps[0] ? allEmps[0].personal.fullName : '',
      verifiedByPosition: allEmps[0] ? ((allEmps[0].employment && allEmps[0].employment.position) || '') : ''
    };
    if (!Array.isArray(draft.personnel) || !draft.personnel.length) {
      draft.personnel = [createBlankPersonRow(draft.startDate || today)];
    }

    const buildEmpOptions = (selectedName) => {
      let html = '<option value="">-- Pilih Karyawan --</option>';
      const names = new Set(allEmps.map(e => e.personal.fullName));
      if (selectedName && !names.has(selectedName)) {
        html += `<option value="${esc(selectedName)}" selected>${esc(selectedName)}</option>`;
      }
      allEmps.forEach(e => {
        const nm = e.personal.fullName;
        const pos = (e.employment && e.employment.position) || '-';
        html += `<option value="${esc(nm)}" ${nm === selectedName ? 'selected' : ''}>${esc(nm)} — ${esc(pos)}</option>`;
      });
      return html;
    };

    const renderPersonnelRowHtml = (p, idx) => {
      const calc = calcOvertimeFormula(draft.activityType, p.hours, p.ump);
      const dates = Array.isArray(p.overtimeDates) ? p.overtimeDates : (p.overtimeDate ? [p.overtimeDate] : []);
      const isKelebihan = String(draft.activityType || '').toLowerCase().includes('kelebihan');
      return `
        <div class="dynamic-list-item or-person-row" data-idx="${idx}" style="margin-bottom:12px;">
          <div class="dynamic-list-header">
            <strong style="font-size:13px;color:#233d7e;">Personil #${idx + 1}</strong>
            <button type="button" class="btn btn-danger-soft btn-xs or-del-person" data-idx="${idx}">Hapus Personil</button>
          </div>
          <div class="form-grid-3">
            <div class="form-group">
              <label>Nama Karyawan <span class="req">*</span></label>
              <select class="or-emp-sel" data-idx="${idx}" required>${buildEmpOptions(p.employeeName)}</select>
            </div>
            <div class="form-group">
              <label>Jabatan / Posisi (Otomatis)</label>
              <input type="text" class="or-pos" value="${esc(p.position)}" readonly style="background:#f1f5f9;" />
            </div>
            <div class="form-group">
              <label>NIP &bull; HO / Site (Otomatis)</label>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <input type="text" class="or-nip" value="${esc(p.nip)}" readonly style="background:#f1f5f9;" placeholder="NIP" />
                <input type="text" class="or-place" value="${esc(p.placement)}" readonly style="background:#f1f5f9;" placeholder="HO / Site" />
              </div>
            </div>

            <div class="form-group col-span-3">
              <label>Tanggal Lembur (Bisa pilih 1 hari atau lebih) <span class="req">*</span></label>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input type="date" class="or-date-picker" data-idx="${idx}" value="${esc(draft.startDate || today)}" style="width:auto;min-width:170px;" />
                <button type="button" class="btn btn-outline btn-xs or-add-date" data-idx="${idx}">+ Tambah Tanggal</button>
                <div class="or-date-chips" style="display:flex;gap:6px;flex-wrap:wrap;flex:1;">
                  ${dates.length ? dates.map(d => `
                    <span class="badge badge-blue" style="padding:4px 9px;gap:6px;">
                      ${formatDate(d)}
                      <button type="button" class="or-rem-date" data-idx="${idx}" data-date="${esc(d)}" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:800;padding:0;line-height:1;">&times;</button>
                    </span>
                  `).join('') : '<span style="font-size:12px;color:#c93434;">Belum ada tanggal dipilih</span>'}
                </div>
              </div>
            </div>

            <div class="form-group">
              <label>Jam Lembur (Input Manual) <span class="req">*</span></label>
              <input type="number" class="or-hours" data-idx="${idx}" min="0" step="0.5" value="${esc(p.hours || 0)}" required />
            </div>
            <div class="form-group">
              <label>${isKelebihan ? 'Rasio Jam (Jam / 8)' : 'Total Jam Lembur (Otomatis)'}</label>
              <input type="text" class="or-total-hours" value="${isKelebihan ? `${calc.rawHours} jam (${(calc.rawHours / 8).toFixed(2)} × 8j)` : `${calc.totalHours} jam`}" readonly style="background:#f1f5f9;font-weight:700;color:#233d7e;" />
            </div>
            <div class="form-group">
              <label>UMP / Gaji Pokok (Rp — Otomatis)</label>
              <input type="number" class="or-ump" data-idx="${idx}" min="0" step="1" value="${esc(p.ump || 0)}" />
            </div>
            <div class="form-group">
              <label>Per Jam (1/173 &times; UMP)</label>
              <input type="text" class="or-per-hour" value="${formatRupiah(calc.perHour)}" readonly style="background:#f1f5f9;" />
            </div>
            <div class="form-group col-span-2">
              <label>Total Biaya Lemburan (Otomatis)</label>
              <input type="text" class="or-total-cost" value="${formatRupiah(calc.totalCost)}" readonly style="background:#eff6ec;border-color:#c4deb9;font-weight:800;font-size:15px;color:#233d7e;" />
            </div>
          </div>
        </div>
      `;
    };

    const syncTopFields = () => {
      const form = $('#sub-recap-form');
      if (!form) return;
      draft.recapNumber = $('[name="recapNumber"]', form).value.trim();
      draft.branch = $('[name="branch"]', form).value;
      draft.startDate = $('[name="startDate"]', form).value;
      draft.endDate = $('[name="endDate"]', form).value;
      draft.activityType = $('[name="activityType"]', form).value;
      draft.description = $('[name="description"]', form).value;
      draft.createdByName = $('[name="createdByName"]', form).value;
      draft.createdByPosition = $('[name="createdByPosition"]', form).value;
      draft.knownByName = $('[name="knownByName"]', form).value;
      draft.knownByPosition = $('[name="knownByPosition"]', form).value;
      draft.verifiedByName = $('[name="verifiedByName"]', form).value;
      draft.verifiedByPosition = $('[name="verifiedByPosition"]', form).value;
    };

    const recalcGrandSummary = () => {
      let grand = 0;
      let totalRaw = 0;
      draft.personnel.forEach((p, idx) => {
        const calc = calcOvertimeFormula(draft.activityType, p.hours, p.ump);
        p.totalHours = calc.totalHours;
        p.perHour = calc.perHour;
        p.totalCost = calc.totalCost;
        grand += calc.totalCost;
        totalRaw += calc.rawHours;

        const rowEl = $(`.or-person-row[data-idx="${idx}"]`);
        if (rowEl) {
          const isKelebihan = String(draft.activityType || '').toLowerCase().includes('kelebihan');
          $('.or-total-hours', rowEl).value = isKelebihan ? `${calc.rawHours} jam (${(calc.rawHours / 8).toFixed(2)} × 8j)` : `${calc.totalHours} jam`;
          $('.or-per-hour', rowEl).value = formatRupiah(calc.perHour);
          $('.or-total-cost', rowEl).value = formatRupiah(calc.totalCost);
        }
      });
      const sample = calcOvertimeFormula(draft.activityType, 2, 5000000);
      const fBadge = $('#or-active-formula-badge');
      if (fBadge) fBadge.textContent = `Rumus Aktif (${draft.activityType}): ${sample.formulaLabel}`;
      const gEl = $('#or-grand-total-display');
      if (gEl) gEl.textContent = formatRupiah(grand);
      const metaEl = $('#or-grand-meta');
      if (metaEl) metaEl.textContent = `${draft.personnel.length} personil • Total ${Math.round(totalRaw * 10) / 10} jam lembur`;
      return grand;
    };

    const mountModal = () => {
      const sample = calcOvertimeFormula(draft.activityType, 2, 5000000);
      openModal({
        title: isEdit ? `Edit Rekap Lembur — ${draft.recapNumber}` : 'Form Rekap Lembur',
        subtitle: 'Bagian 1: Rencana Kegiatan • Bagian 2: Personil yang Ditugaskan • Bagian 3: Persetujuan',
        bodyHtml: `
          <form id="sub-recap-form">
            <div class="form-section-title" style="margin-top:0;">Bagian 1 — Rencana Kegiatan</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>Nomor Rekap Lembur (Otomatis)</label>
                <input type="text" name="recapNumber" id="or-recap-number" value="${esc(draft.recapNumber)}" required style="background:#f1f5f9;font-weight:700;color:#233d7e;" />
              </div>
              <div class="form-group">
                <label>Perusahaan / Site <span class="req">*</span></label>
                <select name="branch" required>${renderSelectOptionsWithCurrent(branches, draft.branch)}</select>
              </div>
              <div class="form-group">
                <label>Jenis Kegiatan <span class="req">*</span></label>
                <select name="activityType" id="or-activity-type" required>${renderSelectOptionsWithCurrent(actTypes, draft.activityType)}</select>
              </div>
              <div class="form-group">
                <label>Dari Tanggal <span class="req">*</span></label>
                <input type="date" name="startDate" id="or-start-date" value="${esc(draft.startDate)}" required />
              </div>
              <div class="form-group">
                <label>Sampai Tanggal <span class="req">*</span></label>
                <input type="date" name="endDate" id="or-end-date" value="${esc(draft.endDate)}" required />
              </div>
              <div class="form-group"></div>
              <div class="form-group col-span-3">
                <label>Uraian Kegiatan <span class="req">*</span></label>
                <textarea name="description" rows="2" required placeholder="Tuliskan uraian rencana kegiatan lembur...">${esc(draft.description)}</textarea>
              </div>
            </div>

            <div class="form-section-title">
              <span>Bagian 2 — Personil yang Ditugaskan</span>
              <button type="button" class="btn btn-primary btn-xs" id="btn-or-add-person">+ Tambah Personil</button>
            </div>
            <div class="alert-inline alert-info" style="margin-bottom:12px;font-size:12.5px;" id="or-active-formula-badge">
              Rumus Aktif (${esc(draft.activityType)}): ${esc(sample.formulaLabel)}
            </div>

            <div id="or-personnel-list">
              ${draft.personnel.map((p, idx) => renderPersonnelRowHtml(p, idx)).join('')}
            </div>

            <div style="background:#eff6ec;border:1px solid #c4deb9;padding:13px 16px;border-radius:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:18px;">
              <div>
                <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;color:#4f813c;">Total Keseluruhan Biaya Lemburan</div>
                <div style="font-size:12px;color:#435370;" id="or-grand-meta"></div>
              </div>
              <div style="font-size:22px;font-weight:800;color:#233d7e;" id="or-grand-total-display">Rp 0</div>
            </div>

            <div class="form-section-title">Bagian 3 — Persetujuan</div>
            <div class="form-grid-3">
              <div class="form-group">
                <label>Dibuat Oleh (Nama Karyawan)</label>
                <select name="createdByName" id="or-created-by">${buildEmpOptions(draft.createdByName)}</select>
                <input type="text" name="createdByPosition" id="or-created-pos" value="${esc(draft.createdByPosition)}" readonly style="margin-top:6px;background:#f1f5f9;font-size:12px;" placeholder="Jabatan otomatis" />
              </div>
              <div class="form-group">
                <label>Diketahui Oleh (Nama Karyawan)</label>
                <select name="knownByName" id="or-known-by">${buildEmpOptions(draft.knownByName)}</select>
                <input type="text" name="knownByPosition" id="or-known-pos" value="${esc(draft.knownByPosition)}" readonly style="margin-top:6px;background:#f1f5f9;font-size:12px;" placeholder="Jabatan otomatis" />
              </div>
              <div class="form-group">
                <label>Diverifikasi Oleh (Nama Karyawan)</label>
                <select name="verifiedByName" id="or-verified-by">${buildEmpOptions(draft.verifiedByName)}</select>
                <input type="text" name="verifiedByPosition" id="or-verified-pos" value="${esc(draft.verifiedByPosition)}" readonly style="margin-top:6px;background:#f1f5f9;font-size:12px;" placeholder="Jabatan otomatis" />
              </div>
            </div>
          </form>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-close-modal>Batal</button>
          <button type="button" class="btn btn-outline" id="btn-save-recap-only">${isEdit ? 'Simpan Perubahan' : 'Simpan Rekap Lembur'}</button>
          <button type="button" class="btn btn-primary" id="btn-save-recap-print">🖨️ Simpan &amp; Print PDF</button>
        `,
        size: 'modal-xl'
      });

      // Regenerate nomor PJL jika tanggal mulai berubah pada mode buat baru
      $('#or-start-date').addEventListener('change', e => {
        draft.startDate = e.target.value;
        if (!isEdit) {
          draft.recapNumber = generateOvertimeRecapNumber(draft.startDate);
          $('#or-recap-number').value = draft.recapNumber;
        }
      });

      // Ubah Jenis Kegiatan -> re-render baris personil & hitung ulang semua rumus!
      $('#or-activity-type').addEventListener('change', () => {
        syncTopFields();
        mountModal();
      });

      // Tambah & hapus personil
      $('#btn-or-add-person').addEventListener('click', () => {
        syncTopFields();
        draft.personnel.push(createBlankPersonRow(draft.startDate || today));
        mountModal();
      });

      $$('.or-del-person').forEach(btn => {
        btn.addEventListener('click', () => {
          syncTopFields();
          const idx = Number(btn.getAttribute('data-idx'));
          if (draft.personnel.length <= 1) {
            toast('Minimal harus ada 1 personil pada Rekap Lembur.', 'error');
            return;
          }
          draft.personnel.splice(idx, 1);
          mountModal();
        });
      });

      // Pilih Nama Karyawan per baris -> auto-fill Jabatan, NIP, HO/Site, dan UMP (Gaji Pokok)
      $$('.or-emp-sel').forEach(sel => {
        sel.addEventListener('change', () => {
          syncTopFields();
          const idx = Number(sel.getAttribute('data-idx'));
          const emp = findEmpByIdOrName(sel.value);
          if (emp) {
            draft.personnel[idx].employeeId = emp.id;
            draft.personnel[idx].employeeName = emp.personal.fullName;
            draft.personnel[idx].position = (emp.employment && emp.employment.position) || '';
            draft.personnel[idx].nip = (emp.employment && emp.employment.employeeCode) || '';
            draft.personnel[idx].placement = getEmployeePlacement(emp);
            draft.personnel[idx].ump = Number((emp.compensation && emp.compensation.baseSalary) || 0);
          } else {
            draft.personnel[idx].employeeId = '';
            draft.personnel[idx].employeeName = '';
            draft.personnel[idx].position = '';
            draft.personnel[idx].nip = '';
            draft.personnel[idx].placement = '';
            draft.personnel[idx].ump = 0;
          }
          mountModal();
        });
      });

      // Tambah / hapus tanggal lembur (multi-date)
      $$('.or-add-date').forEach(btn => {
        btn.addEventListener('click', () => {
          syncTopFields();
          const idx = Number(btn.getAttribute('data-idx'));
          const picker = $(`.or-date-picker[data-idx="${idx}"]`);
          const val = picker ? picker.value : '';
          if (!val) return;
          draft.personnel[idx].overtimeDates = Array.isArray(draft.personnel[idx].overtimeDates) ? draft.personnel[idx].overtimeDates : [];
          if (!draft.personnel[idx].overtimeDates.includes(val)) {
            draft.personnel[idx].overtimeDates.push(val);
            draft.personnel[idx].overtimeDates.sort();
          }
          mountModal();
        });
      });

      $$('.or-rem-date').forEach(btn => {
        btn.addEventListener('click', () => {
          syncTopFields();
          const idx = Number(btn.getAttribute('data-idx'));
          const targetDate = btn.getAttribute('data-date');
          draft.personnel[idx].overtimeDates = (draft.personnel[idx].overtimeDates || []).filter(d => d !== targetDate);
          mountModal();
        });
      });

      // Input Jam Lembur & UMP -> hitung real-time tanpa kehilangan fokus!
      $$('.or-hours').forEach(inp => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.getAttribute('data-idx'));
          draft.personnel[idx].hours = Number(inp.value || 0);
          recalcGrandSummary();
        });
      });

      $$('.or-ump').forEach(inp => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.getAttribute('data-idx'));
          draft.personnel[idx].ump = Number(inp.value || 0);
          recalcGrandSummary();
        });
      });

      // Persetujuan: auto-fill Jabatan / Posisi mengikuti Nama Karyawan
      const bindApproverSelect = (selId, posId) => {
        const sel = $(selId);
        const posInp = $(posId);
        sel.addEventListener('change', () => {
          const emp = findEmpByIdOrName(sel.value);
          posInp.value = emp ? ((emp.employment && emp.employment.position) || '-') : '';
        });
      };
      bindApproverSelect('#or-created-by', '#or-created-pos');
      bindApproverSelect('#or-known-by', '#or-known-pos');
      bindApproverSelect('#or-verified-by', '#or-verified-pos');

      recalcGrandSummary();

      const submitRecap = async (openPrintAfter) => {
        syncTopFields();
        const form = $('#sub-recap-form');
        if (!form.reportValidity()) return;
        const invalidPerson = draft.personnel.find(p => !p.employeeName || !(p.overtimeDates && p.overtimeDates.length));
        if (invalidPerson) {
          toast('Pastikan setiap personil sudah dipilih Nama Karyawan dan minimal 1 Tanggal Lembur.', 'error');
          return;
        }
        const grand = recalcGrandSummary();
        const payload = Object.assign({}, draft, {
          date: draft.startDate,
          category: draft.activityType,
          grandTotalCost: grand
        });

        setLoading(true, isEdit ? 'Memperbarui Rekap Lembur...' : 'Menyimpan Rekap Lembur...');
        try {
          const saved = await window.HRStorage.saveSubRecord('overtimeRecaps', payload);
          closeModal();
          toast(isEdit ? 'Rekap Lembur berhasil diperbarui.' : 'Rekap Lembur berhasil disimpan!', 'success');
          await refreshAllData(true);
          if (openPrintAfter) openOvertimeRecapPrintModal(saved || payload);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      };

      $('#btn-save-recap-only').addEventListener('click', () => submitRecap(false));
      $('#btn-save-recap-print').addEventListener('click', () => submitRecap(true));
    };

    mountModal();
  }

  function openOvertimeRecapPrintModal(rec) {
    const logoUrl = new URL('assets/logo-bie.png', window.location.href).href;
    const rows = rec.personnel || [];
    const grand = Number(rec.grandTotalCost) || rows.reduce((s, p) => s + (Number(p.totalCost) || 0), 0);
    const isKelebihan = String(rec.activityType || '').toLowerCase().includes('kelebihan');

    const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap_Lembur_${esc(rec.recapNumber || 'PJL')}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #142240; margin: 0; font-size: 11px; line-height: 1.45; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10px; border-bottom: 3px solid #233d7e; position: relative; }
    .header::after { content: ''; position: absolute; left: 0; bottom: -6px; width: 30%; height: 3px; background: #669B51; }
    .header img { height: 40px; object-fit: contain; }
    .header-title { text-align: right; }
    .header-title h1 { margin: 0; font-size: 16px; color: #233d7e; letter-spacing: 0.04em; }
    .header-title p { margin: 2px 0 0; font-size: 10.5px; color: #435370; }
    .section-title { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #233d7e; margin: 12px 0 6px; }
    table.info { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.info td { padding: 4px 8px; border-bottom: 1px solid #edf1fa; vertical-align: top; }
    table.info td.lbl { width: 16%; color: #546480; font-weight: 600; }
    table.info td.val { width: 34%; font-weight: 600; }
    table.grid { width: 100%; border-collapse: collapse; margin-top: 4px; }
    table.grid th { background: #233d7e; color: #fff; padding: 6px 7px; text-align: left; font-size: 10px; text-transform: uppercase; }
    table.grid td { padding: 6px 7px; border-bottom: 1px solid #dfe6f2; vertical-align: top; }
    table.grid td.num, table.grid th.num { text-align: right; white-space: nowrap; }
    table.grid tr.total-row td { background: #eff6ec; border-top: 2px solid #669B51; border-bottom: 2px solid #233d7e; font-weight: 800; font-size: 12px; color: #233d7e; }
    .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 26px; text-align: center; }
    .sign-space { height: 52px; }
    .sign-name { font-weight: 700; text-decoration: underline; }
    .sign-role { font-size: 10px; color: #546480; }
  </style>
</head>
<body>
  <div class="header">
    <img src="${esc(logoUrl)}" alt="PT Bumiyasa Indonesia Energi" />
    <div class="header-title">
      <h1>REKAP LEMBUR KARYAWAN</h1>
      <p>PT Bumiyasa Indonesia Energi &bull; Divisi Human Resources</p>
    </div>
  </div>

  <div class="section-title">Bagian 1 — Rencana Kegiatan</div>
  <table class="info">
    <tr>
      <td class="lbl">Nomor Rekap Lembur</td><td class="val">${esc(rec.recapNumber || '-')}</td>
      <td class="lbl">Perusahaan / Site</td><td class="val">${esc(rec.branch || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Periode Tanggal</td><td class="val">${formatDateLongId(rec.startDate)} &ndash; ${formatDateLongId(rec.endDate)}</td>
      <td class="lbl">Jenis Kegiatan</td><td class="val">${esc(rec.activityType || '-')}</td>
    </tr>
    <tr>
      <td class="lbl">Uraian Kegiatan</td><td class="val" colspan="3">${esc(rec.description || '-')}</td>
    </tr>
  </table>

  <div class="section-title">Bagian 2 — Personil yang Ditugaskan</div>
  <table class="grid">
    <thead>
      <tr>
        <th style="width:28px;">No</th>
        <th>Nama Karyawan</th>
        <th>Jabatan / Posisi</th>
        <th>NIP</th>
        <th>HO / Site</th>
        <th>Tanggal Lembur</th>
        <th class="num">Jam</th>
        <th class="num">${isKelebihan ? 'Rasio (Jam/8)' : 'Total Jam'}</th>
        <th class="num">UMP (Rp)</th>
        <th class="num">Per Jam (Rp)</th>
        <th class="num">Total Biaya (Rp)</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((p, i) => `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(p.employeeName)}</strong></td>
          <td>${esc(p.position || '-')}</td>
          <td>${esc(p.nip || '-')}</td>
          <td>${esc(p.placement || '-')}</td>
          <td>${esc((p.overtimeDates || []).map(formatDate).join(', '))}</td>
          <td class="num">${esc(p.hours)}</td>
          <td class="num">${isKelebihan ? (Number(p.hours || 0) / 8).toFixed(2) : esc(p.totalHours)}</td>
          <td class="num">${formatRupiah(p.ump)}</td>
          <td class="num">${formatRupiah(p.perHour)}</td>
          <td class="num"><strong>${formatRupiah(p.totalCost)}</strong></td>
        </tr>
      `).join('')}
      <tr class="total-row">
        <td colspan="10" style="text-align:right;">TOTAL KESELURUHAN BIAYA LEMBURAN</td>
        <td class="num">${formatRupiah(grand)}</td>
      </tr>
    </tbody>
  </table>

  <div class="sign-grid">
    <div>
      <div>Dibuat Oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${esc(rec.createdByName || '____________________')}</div>
      <div class="sign-role">${esc(rec.createdByPosition || '')}</div>
    </div>
    <div>
      <div>Diketahui Oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${esc(rec.knownByName || '____________________')}</div>
      <div class="sign-role">${esc(rec.knownByPosition || '')}</div>
    </div>
    <div>
      <div>Diverifikasi Oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${esc(rec.verifiedByName || '____________________')}</div>
      <div class="sign-role">${esc(rec.verifiedByPosition || '')}</div>
    </div>
  </div>
</body>
</html>`;

    openPrintablePdfModal(`Pratinjau Cetak PDF — Rekap Lembur (${rec.recapNumber || ''})`, htmlDoc);
  }

  function exportOvertimeRecapsCsv() {
    const list = state.data.overtimeRecaps || [];
    if (!list.length) return toast('Belum ada data Rekap Lembur untuk diunduh.', 'info');
    const headers = ['Nomor Rekap Lembur', 'Perusahaan / Site', 'Dari Tanggal', 'Sampai Tanggal', 'Jenis Kegiatan', 'Uraian Kegiatan', 'Nama Karyawan', 'Jabatan / Posisi', 'NIP', 'HO / Site', 'Tanggal Lembur', 'Jam Lembur', 'Total Jam Lembur', 'UMP (Rp)', 'Per Jam (Rp)', 'Total Biaya Lemburan (Rp)', 'Dibuat Oleh', 'Diketahui Oleh', 'Diverifikasi Oleh'];
    const rows = [];
    list.forEach(r => {
      (r.personnel || []).forEach(p => {
        rows.push([
          r.recapNumber, r.branch, r.startDate, r.endDate, r.activityType, r.description,
          p.employeeName, p.position, p.nip, p.placement, (p.overtimeDates || []).join('; '),
          p.hours, p.totalHours, p.ump, p.perHour, p.totalCost,
          `${r.createdByName || ''} (${r.createdByPosition || ''})`,
          `${r.knownByName || ''} (${r.knownByPosition || ''})`,
          `${r.verifiedByName || ''} (${r.verifiedByPosition || ''})`
        ]);
      });
    });
    downloadCsvFile(headers, rows, `Rekap_Lembur_PT_BIE_${getTodayIso()}.csv`, 'File CSV Rekap Lembur berhasil diunduh.');
  }

  /* ==========================================================================
   * 4B. MASTER DATA VIEW (DEPARTEMEN, STATUS KERJA, UNIT/CABANG, JABATAN/POSISI)
   * ========================================================================*/
  const MASTER_CATEGORIES = [
    {
      key: 'departments',
      empField: 'department',
      label: 'Departemen',
      singular: 'Departemen',
      placeholder: 'Contoh: Research & Development',
      desc: 'Daftar departemen atau divisi di struktur organisasi perusahaan.',
      color: 'blue',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/></svg>'
    },
    {
      key: 'employmentStatuses',
      empField: 'employmentStatus',
      label: 'Status Kerja',
      singular: 'Status Kerja',
      placeholder: 'Contoh: Outsource / Paruh Waktu',
      desc: 'Jenis status kepegawaian (Tetap, Kontrak/PKWT, Magang, Freelance, dll.).',
      color: 'teal',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/></svg>'
    },
    {
      key: 'branches',
      empField: 'branch',
      label: 'Perusahaan / Site',
      singular: 'Perusahaan / Site',
      placeholder: 'Contoh: Cabang Semarang',
      desc: 'Lokasi kantor pusat, cabang, unit operasional, atau remote.',
      color: 'amber',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>'
    },
    {
      key: 'positions',
      empField: 'position',
      label: 'Jabatan / Posisi',
      singular: 'Jabatan / Posisi',
      placeholder: 'Contoh: Payroll Specialist',
      desc: 'Daftar jabatan atau posisi kerja yang tersedia saat input karyawan.',
      color: 'purple',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>'
    },
    {
      key: 'activeStatuses',
      empField: 'activeStatus',
      label: 'Status Karyawan',
      singular: 'Status Karyawan',
      placeholder: 'Contoh: Aktif / Non-Aktif / Cuti Panjang',
      desc: 'Status keaktifan karyawan di perusahaan (Aktif, Non-Aktif, dll.).',
      color: 'teal',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>'
    },
    {
      key: 'grades',
      empField: 'grade',
      label: 'Level / Grade',
      singular: 'Level / Grade',
      placeholder: 'Contoh: Grade 9 - C-Level / Executive',
      desc: 'Daftar jenjang level atau grade jabatan karyawan di perusahaan.',
      color: 'blue',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>'
    },
    {
      key: 'travelAllowances',
      empField: null,
      isMatrix: true,
      label: 'Allowance Dinas',
      singular: 'Ketentuan Allowance',
      placeholder: '',
      desc: 'Ketentuan nominal Allowance Perjalanan Dinas / hari berdasarkan kombinasi Perusahaan / Site (Tujuan) dan Level / Grade.',
      color: 'teal',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>'
    },
    {
      key: 'leaveTypes',
      empField: 'leaveType',
      collection: 'leaves',
      usageUnit: 'pengajuan',
      label: 'Jenis Cuti / Izin',
      singular: 'Jenis Cuti / Izin',
      placeholder: 'Contoh: Cuti Menikah / Cuti Haji / Izin Duka',
      desc: 'Daftar kategori cuti dan izin yang tersedia saat menginput Cuti & Izin karyawan.',
      color: 'green',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>'
    },
    {
      key: 'bulkPayslips',
      empField: null,
      isBulkPayslip: true,
      label: 'Bulk Upload Slip Gaji',
      singular: 'Bulk Upload Slip Gaji',
      placeholder: '',
      desc: 'Upload file CSV Slip Gaji massal, filter otomatis berdasarkan NIK karyawan, lalu distribusikan ke masing-masing profil karyawan.',
      color: 'blue',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>'
    },
    {
      key: 'overtimeActivityTypes',
      empField: 'activityType',
      collection: 'overtimeRecaps',
      usageUnit: 'rekap',
      label: 'Jenis Kegiatan Lembur',
      singular: 'Jenis Kegiatan Lembur',
      placeholder: 'Contoh: Penggantian / Overtime / Kelebihan Jam Kerja',
      desc: 'Jenis kegiatan pada menu Rekap Lembur beserta rumus perhitungannya (Penggantian, Overtime, Kelebihan Jam Kerja).',
      color: 'teal',
      iconSvg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
    }
  ];

  function countMasterUsage(cat, value) {
    if (cat.collection === 'leaves') {
      return (state.data.leaves || []).filter(l => l[cat.empField] === value).length;
    }
    if (cat.collection === 'overtimeRecaps') {
      return (state.data.overtimeRecaps || []).filter(r => r[cat.empField] === value).length;
    }
    return (state.data.employees || []).filter(e => {
      if (!e.employment) return false;
      const cur = cat.empField === 'activeStatus' ? getEffectiveActiveStatus(e) : e.employment[cat.empField];
      return cur === value;
    }).length;
  }

  function renderMasterDataPage() {
    const activeCat = MASTER_CATEGORIES.find(c => c.key === state.masterTab) || MASTER_CATEGORIES[0];
    const isAllowanceTab = activeCat.key === 'travelAllowances';
    const isBulkPayslipTab = activeCat.key === 'bulkPayslips';
    const items = isAllowanceTab
      ? getTravelAllowances()
      : (isBulkPayslipTab ? (state.data.payslips || []) : getMasterList(activeCat.key));

    const kpiThemeClasses = ['kpi-navy', 'kpi-green', 'kpi-teal', 'kpi-forest', 'kpi-deep-navy', 'kpi-slate-blue', 'kpi-olive', 'kpi-navy', 'kpi-green', 'kpi-teal'];

    let bodyCardHtml = '';
    if (isBulkPayslipTab) {
      const staged = state.bulkPayslipRows || [];
      const readyCount = staged.filter(r => r.matchStatus === 'ready').length;
      const notFoundCount = staged.filter(r => r.matchStatus === 'not_found').length;
      const restrictedCount = staged.filter(r => r.matchStatus === 'restricted').length;

      const filteredStaged = staged.filter(r => {
        if (state.bulkFilterStatus && r.matchStatus !== state.bulkFilterStatus) return false;
        if (state.bulkFilterPlacement && r.placement !== state.bulkFilterPlacement) return false;
        if (state.bulkSearch.trim()) {
          const q = state.bulkSearch.trim().toLowerCase();
          const hay = `${r.nik} ${r.employeeName} ${r.employeeCode} ${r.record.period}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const allPeriods = Array.from(new Set((state.data.payslips || []).map(p => p.period).filter(Boolean))).sort().reverse();
      const distributedList = (state.data.payslips || []).filter(ps => {
        if (state.bulkDistPeriod && ps.period !== state.bulkDistPeriod) return false;
        return true;
      }).sort((a, b) => String(b.period || '').localeCompare(String(a.period || '')));

      bodyCardHtml = `
        <div class="card" style="margin-bottom:18px;">
          <div class="card-header">
            <div>
              <h3>Bulk Upload — Slip Gaji (Filter &amp; Distribusi Berdasarkan NIK Karyawan)</h3>
              <p>${isAdmin() ? 'Upload CSV slip gaji seluruh karyawan — otomatis dicocokkan berdasarkan NIK dan didistribusikan ke Modul 03 masing-masing karyawan.' : 'Upload CSV slip gaji — otomatis difilter berdasarkan NIK khusus karyawan Penempatan Site (karyawan Head Office otomatis dilewati).'}</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-download-bulk-ps-template">⬇ Download Template CSV</button>
          </div>
          <div class="card-body">
            <div class="upload-box" style="margin-bottom:16px;">
              <div class="upload-row">
                <div>
                  <strong style="font-size:13.5px;color:#233d7e;">Unggah File CSV Slip Gaji</strong>
                  <div style="font-size:12px;color:#64748b;">Mendukung pemisah koma (<code>,</code>) maupun titik koma (<code>;</code>) dari Excel. Pencocokan dilakukan otomatis berdasarkan kolom <strong>NIK</strong>.</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <label class="btn btn-primary btn-sm" style="margin:0;cursor:pointer;">
                    📤 Pilih File CSV Slip Gaji
                    <input type="file" id="bulk-ps-file-input" accept=".csv,text/csv" style="display:none;" />
                  </label>
                  ${staged.length ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-clear-bulk-ps">Bersihkan</button>` : ''}
                </div>
              </div>
              ${state.bulkFileName ? `<div style="margin-top:8px;font-size:12.5px;color:#4f813c;font-weight:600;">📄 File dimuat: ${esc(state.bulkFileName)} (${staged.length} baris data)</div>` : ''}
            </div>

            ${staged.length ? `
              <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:14px;background:#f7f9fc;padding:12px 14px;border-radius:10px;border:1px solid #dfe6f2;">
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <span class="badge badge-green">✓ Siap Distribusi: ${readyCount}</span>
                  <span class="badge badge-red">✗ NIK Tidak Ditemukan: ${notFoundCount}</span>
                  ${restrictedCount ? `<span class="badge badge-amber">🔒 Dilewati (Head Office): ${restrictedCount}</span>` : ''}
                </div>
                <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
                  <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;margin:0;">
                    <input type="checkbox" id="bulk-ps-overwrite" ${state.bulkOverwrite ? 'checked' : ''} />
                    <span>Timpa jika periode sudah ada</span>
                  </label>
                  <button type="button" class="btn btn-success btn-sm" id="btn-distribute-bulk-ps" ${readyCount === 0 ? 'disabled' : ''}>
                    🚀 Distribusikan Slip Gaji (${readyCount} Karyawan)
                  </button>
                </div>
              </div>

              <div class="filter-bar">
                <div class="search-box">
                  <span class="search-icon">🔍</span>
                  <input type="text" id="bulk-ps-search" value="${esc(state.bulkSearch)}" placeholder="Filter pratinjau berdasarkan NIK atau Nama Karyawan..." />
                </div>
                <select id="bulk-ps-filter-status">
                  <option value="" ${!state.bulkFilterStatus ? 'selected' : ''}>Semua Status Cocok</option>
                  <option value="ready" ${state.bulkFilterStatus === 'ready' ? 'selected' : ''}>Siap Distribusi (${readyCount})</option>
                  <option value="not_found" ${state.bulkFilterStatus === 'not_found' ? 'selected' : ''}>NIK Tidak Ditemukan (${notFoundCount})</option>
                  <option value="restricted" ${state.bulkFilterStatus === 'restricted' ? 'selected' : ''}>Dilewati Head Office (${restrictedCount})</option>
                </select>
                <select id="bulk-ps-filter-placement">
                  ${renderSelectOptions(['Head Office', 'Site'], state.bulkFilterPlacement, 'Semua Penempatan')}
                </select>
              </div>

              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Baris</th>
                      <th>NIK Karyawan</th>
                      <th>Nama Karyawan (Hasil Filter NIK)</th>
                      <th>Penempatan</th>
                      <th>Periode</th>
                      <th>Total Pendapatan</th>
                      <th>Total Potongan</th>
                      <th>Take Home Pay</th>
                      <th>Status Validasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredStaged.map(r => `
                      <tr>
                        <td>#${r.rowNum}</td>
                        <td><code>${esc(r.nik || '-')}</code></td>
                        <td>
                          <strong>${esc(r.employeeName)}</strong>
                          ${r.employeeCode !== '-' ? `<div style="font-size:11.5px;color:#64748b;">${esc(r.employeeCode)}</div>` : ''}
                        </td>
                        <td>${r.placement !== '-' ? `<span class="badge ${r.placement === 'Site' ? 'badge-teal' : 'badge-blue'}">${esc(r.placement)}</span>` : '-'}</td>
                        <td>${esc(formatPeriodId(r.record.period))}</td>
                        <td>${formatRupiah(r.record.totalEarnings)}</td>
                        <td style="color:#c93434;">${formatRupiah(r.record.totalDeductions)}</td>
                        <td><strong style="color:#233d7e;">${formatRupiah(r.record.takeHomePay)}</strong></td>
                        <td>
                          <span class="badge ${r.matchStatus === 'ready' ? 'badge-green' : (r.matchStatus === 'restricted' ? 'badge-amber' : 'badge-red')}">${esc(r.matchMessage)}</span>
                        </td>
                      </tr>
                    `).join('') || `<tr><td colspan="9"><div class="empty-state">Tidak ada baris yang cocok dengan filter.</div></td></tr>`}
                  </tbody>
                </table>
              </div>
            ` : `
              <div class="empty-state" style="padding:24px 16px;">
                <strong>Belum ada file CSV yang diunggah</strong>
                <p style="margin:4px 0 0;">1. Klik <strong>Download Template CSV</strong> &rarr; 2. Isi nominal gaji/tunjangan/potongan di Excel &rarr; 3. Pilih file CSV untuk filter NIK &amp; distribusi otomatis ke masing-masing karyawan.</p>
              </div>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>Arsip Slip Gaji Terdistribusi (${distributedList.length})</h3>
              <p>Slip gaji yang sudah masuk ke masing-masing profil karyawan (Modul 03 &rarr; Slip Gaji)</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <select id="bulk-dist-period-filter" style="width:auto;min-width:170px;">
                <option value="">Semua Periode</option>
                ${allPeriods.map(p => `<option value="${esc(p)}" ${state.bulkDistPeriod === p ? 'selected' : ''}>${esc(formatPeriodId(p))}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="btn-export-all-ps-csv">⬇ Ekspor CSV</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Karyawan &amp; NIK</th>
                  <th>Penempatan</th>
                  <th>Periode</th>
                  <th>Total Pendapatan</th>
                  <th>Total Potongan</th>
                  <th>Take Home Pay</th>
                  <th>Sumber</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${distributedList.length ? distributedList.map(ps => {
                  const emp = (state.data.employees || []).find(e => e.id === ps.employeeId);
                  return `
                    <tr>
                      <td>
                        <strong>${esc((emp && emp.personal && emp.personal.fullName) || '-')}</strong>
                        <div style="font-size:11.5px;color:#64748b;">NIK: ${esc((emp && emp.personal && emp.personal.nik) || ps.nik || '-')}</div>
                      </td>
                      <td>${emp ? `<span class="badge ${getEmployeePlacement(emp) === 'Site' ? 'badge-teal' : 'badge-blue'}">${esc(getEmployeePlacement(emp))}</span>` : '-'}</td>
                      <td><strong>${esc(formatPeriodId(ps.period))}</strong></td>
                      <td>${formatRupiah(ps.totalEarnings)}</td>
                      <td style="color:#c93434;">${formatRupiah(ps.totalDeductions)}</td>
                      <td><strong style="color:#233d7e;">${formatRupiah(ps.takeHomePay)}</strong></td>
                      <td><span class="badge ${ps.source === 'Bulk Upload' ? 'badge-teal' : 'badge-blue'}">${esc(ps.source || 'Manual')}</span></td>
                      <td>
                        <div style="display:flex;gap:5px;flex-wrap:nowrap;">
                          <button type="button" class="btn btn-success btn-xs btn-bulk-print-ps" data-id="${esc(ps.id)}">Print PDF</button>
                          ${emp ? `<button type="button" class="btn btn-outline btn-xs btn-bulk-open-emp" data-emp-id="${esc(emp.id)}">Profil</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `<tr><td colspan="8"><div class="empty-state">Belum ada Slip Gaji yang terdistribusi.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (isAllowanceTab) {
      const branches = getMasterList('branches');
      const grades = getMasterList('grades');
      const filteredRules = items.filter(r => {
        if (state.taFilterBranch && r.branch !== state.taFilterBranch) return false;
        if (state.taFilterGrade && r.grade !== state.taFilterGrade) return false;
        return true;
      });

      bodyCardHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Ketentuan Nominal Allowance Perjalanan Dinas (${filteredRules.length} tarif)</h3>
              <p>${esc(activeCat.desc)} Nominal di sini otomatis mengisi field <strong>Allowance</strong> saat HR membuat Perjalanan Dinas.</p>
            </div>
          </div>
          <div class="card-body">
            <form id="master-ta-add-form" class="dynamic-list-item" style="margin-bottom:18px;">
              <div style="font-size:13px;font-weight:700;margin-bottom:10px;color:#233d7e;">Tambah / Perbarui Ketentuan Nominal Allowance</div>
              <div class="form-grid-3" style="align-items:end;">
                <div class="form-group" style="margin:0;">
                  <label>Perusahaan / Site (Tujuan) <span class="req">*</span></label>
                  <select id="ta-branch-input" required>${renderSelectOptions(branches, branches[0])}</select>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Level / Grade <span class="req">*</span></label>
                  <select id="ta-grade-input" required>${renderSelectOptions(grades, grades[0])}</select>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Nominal Allowance / Hari (Rp) <span class="req">*</span></label>
                  <div style="display:flex;gap:8px;">
                    <input type="number" id="ta-amount-input" min="0" step="1" required placeholder="Contoh: 450000" />
                    <button type="submit" class="btn btn-primary btn-sm">Simpan Tarif</button>
                  </div>
                </div>
              </div>
            </form>

            <div class="filter-bar">
              <select id="ta-filter-branch">${renderSelectOptions(branches, state.taFilterBranch, 'Filter: Semua Perusahaan / Site')}</select>
              <select id="ta-filter-grade">${renderSelectOptions(grades, state.taFilterGrade, 'Filter: Semua Level / Grade')}</select>
            </div>

            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:60px;">No</th>
                    <th>Perusahaan / Site (Tujuan)</th>
                    <th>Level / Grade</th>
                    <th>Nominal Allowance / Hari</th>
                    <th style="width:160px;">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredRules.length ? filteredRules.map((r, i) => `
                    <tr>
                      <td>${i + 1}</td>
                      <td><strong>${esc(r.branch)}</strong></td>
                      <td><span class="badge badge-blue">${esc(r.grade)}</span></td>
                      <td><strong style="color:#4f813c;">${formatRupiah(r.dailyAllowance)}</strong> <span style="font-size:11.5px;color:#64748b;">/ hari</span></td>
                      <td>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="btn btn-outline btn-xs btn-edit-ta" data-ta-id="${esc(r.id)}">Edit</button>
                          <button type="button" class="btn btn-danger-soft btn-xs btn-del-ta" data-ta-id="${esc(r.id)}">Hapus</button>
                        </div>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="5"><div class="empty-state">Tidak ada ketentuan allowance yang cocok dengan filter.</div></td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else {
      bodyCardHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Kelola ${esc(activeCat.label)}</h3>
              <p>${esc(activeCat.desc)} Perubahan langsung tersinkron ke form Tambah/Edit Karyawan dan filter pencarian.</p>
            </div>
          </div>
          <div class="card-body">
            <form id="master-add-form" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px;align-items:center;">
              <input type="text" id="master-new-value" required placeholder="${esc(activeCat.placeholder)}" style="flex:1;min-width:240px;" />
              <button type="submit" class="btn btn-primary">+ Tambah ${esc(activeCat.singular)}</button>
            </form>

            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:64px;">No</th>
                    <th>Nama ${esc(activeCat.label)}</th>
                    <th style="width:180px;">Digunakan</th>
                    <th style="width:170px;">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.length ? items.map((val, idx) => {
                    const usedCount = countMasterUsage(activeCat, val);
                    const unitLabel = activeCat.usageUnit || 'karyawan';
                    return `
                      <tr>
                        <td>${idx + 1}</td>
                        <td><strong>${esc(val)}</strong></td>
                        <td><span class="badge ${usedCount > 0 ? 'badge-blue' : 'badge-slate'}">${usedCount} ${esc(unitLabel)}</span></td>
                        <td>
                          <div style="display:flex;gap:6px;">
                            <button type="button" class="btn btn-outline btn-xs btn-edit-master" data-idx="${idx}">Edit</button>
                            <button type="button" class="btn btn-danger-soft btn-xs btn-del-master" data-idx="${idx}">Hapus</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('') : `<tr><td colspan="4"><div class="empty-state">Belum ada data ${esc(activeCat.label)}. Tambahkan melalui form di atas.</div></td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    $('#main-content').innerHTML = `
      <div class="kpi-grid kpi-grid-6">
        ${MASTER_CATEGORIES.map((c, idx) => {
          const count = c.key === 'travelAllowances'
            ? getTravelAllowances().length
            : (c.key === 'bulkPayslips' ? (state.data.payslips || []).length : getMasterList(c.key).length);
          const isAct = c.key === activeCat.key;
          const themeClass = kpiThemeClasses[idx % kpiThemeClasses.length];
          const subCaption = c.key === 'travelAllowances'
            ? 'Atur tarif dinas per cabang & grade'
            : (c.key === 'bulkPayslips' ? 'Upload CSV & distribusi per NIK' : 'Klik untuk kelola ' + esc(c.label.toLowerCase()));
          return `
            <div class="kpi-card ${themeClass} ${isAct ? 'kpi-active-ring' : ''}" data-master-card="${c.key}" style="cursor:pointer;">
              <div>
                <div class="kpi-label">${esc(c.label)}</div>
                <div class="kpi-value">${count}</div>
                <div class="kpi-sub">${subCaption}</div>
              </div>
              <div class="kpi-icon ${c.color}">
                ${c.iconSvg}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="tabs-bar">
        ${MASTER_CATEGORIES.map((c, idx) => {
          const count = c.key === 'travelAllowances'
            ? getTravelAllowances().length
            : (c.key === 'bulkPayslips' ? (state.data.payslips || []).length : getMasterList(c.key).length);
          return `
            <button type="button" class="tab-btn ${c.key === activeCat.key ? 'active' : ''}" data-master-tab="${c.key}">
              ${idx + 1}. ${esc(c.label)} (${count})
            </button>
          `;
        }).join('')}
      </div>

      ${bodyCardHtml}
    `;

    $$('[data-master-card], [data-master-tab]').forEach(el => {
      el.addEventListener('click', () => {
        state.masterTab = el.getAttribute('data-master-card') || el.getAttribute('data-master-tab');
        renderMasterDataPage();
      });
    });

    if (isBulkPayslipTab) {
      $('#btn-download-bulk-ps-template').addEventListener('click', downloadBulkPayslipTemplateCsv);
      $('#btn-export-all-ps-csv').addEventListener('click', () => exportPayslipsCsv(null));
      $('#bulk-dist-period-filter').addEventListener('change', e => {
        state.bulkDistPeriod = e.target.value;
        renderMasterDataPage();
      });

      const fileInp = $('#bulk-ps-file-input');
      if (fileInp) {
        fileInp.addEventListener('change', async () => {
          const f = fileInp.files[0];
          if (!f) return;
          try {
            const text = await f.text();
            const parsedRows = parseBulkPayslipCsv(text);
            state.bulkPayslipRows = parsedRows;
            state.bulkFileName = f.name;
            state.bulkFilterStatus = '';
            state.bulkFilterPlacement = '';
            state.bulkSearch = '';
            toast(`${parsedRows.length} baris berhasil dibaca dari ${f.name}.`, 'info');
            renderMasterDataPage();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      const clearBtn = $('#btn-clear-bulk-ps');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          state.bulkPayslipRows = [];
          state.bulkFileName = '';
          renderMasterDataPage();
        });
      }

      const ovChk = $('#bulk-ps-overwrite');
      if (ovChk) {
        ovChk.addEventListener('change', e => { state.bulkOverwrite = e.target.checked; });
      }

      const bSearch = $('#bulk-ps-search');
      if (bSearch) {
        bSearch.addEventListener('input', e => {
          state.bulkSearch = e.target.value;
          renderMasterDataPage();
          const inp = $('#bulk-ps-search');
          if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        });
      }
      const bStatus = $('#bulk-ps-filter-status');
      if (bStatus) bStatus.addEventListener('change', e => { state.bulkFilterStatus = e.target.value; renderMasterDataPage(); });
      const bPlace = $('#bulk-ps-filter-placement');
      if (bPlace) bPlace.addEventListener('change', e => { state.bulkFilterPlacement = e.target.value; renderMasterDataPage(); });

      const distBtn = $('#btn-distribute-bulk-ps');
      if (distBtn) {
        distBtn.addEventListener('click', async () => {
          const readyRecords = (state.bulkPayslipRows || [])
            .filter(r => r.matchStatus === 'ready')
            .map(r => r.record);
          if (!readyRecords.length) {
            toast('Tidak ada baris yang siap didistribusikan.', 'error');
            return;
          }
          setLoading(true, `Mendistribusikan ${readyRecords.length} Slip Gaji ke masing-masing karyawan...`);
          try {
            const res = await window.HRStorage.bulkSavePayslips(readyRecords, state.bulkOverwrite);
            state.bulkPayslipRows = [];
            state.bulkFileName = '';
            toast(`Distribusi selesai! ${res.inserted} baru, ${res.updated} diperbarui${res.skipped ? `, ${res.skipped} dilewati` : ''}.`, 'success');
            await refreshAllData(true);
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            setLoading(false);
          }
        });
      }

      $$('.btn-bulk-print-ps').forEach(btn => {
        btn.addEventListener('click', () => {
          const ps = (state.data.payslips || []).find(x => x.id === btn.getAttribute('data-id'));
          const emp = ps && (state.data.employees || []).find(e => e.id === ps.employeeId);
          if (ps && emp) openPayslipPrintModal(emp, ps);
        });
      });

      $$('.btn-bulk-open-emp').forEach(btn => {
        btn.addEventListener('click', () => {
          state.profileSubTab3 = 'payslips';
          navigate('profile', { employeeId: btn.getAttribute('data-emp-id'), profileTab: 'compensation' });
        });
      });
      return;
    }

    if (isAllowanceTab) {
      $('#ta-filter-branch').addEventListener('change', e => { state.taFilterBranch = e.target.value; renderMasterDataPage(); });
      $('#ta-filter-grade').addEventListener('change', e => { state.taFilterGrade = e.target.value; renderMasterDataPage(); });

      $('#master-ta-add-form').addEventListener('submit', async e => {
        e.preventDefault();
        const branch = $('#ta-branch-input').value;
        const grade = $('#ta-grade-input').value;
        const dailyAllowance = Number($('#ta-amount-input').value || 0);
        if (!branch || !grade) return;

        const rules = [...getTravelAllowances()];
        const existingIdx = rules.findIndex(r => r.branch === branch && r.grade === grade);
        if (existingIdx >= 0) {
          rules[existingIdx] = Object.assign({}, rules[existingIdx], { dailyAllowance });
        } else {
          rules.unshift({ id: 'ta_' + Date.now(), branch, grade, dailyAllowance });
        }

        const nextMaster = Object.assign({}, state.data.masterData, { travelAllowances: rules });
        setLoading(true, 'Menyimpan ketentuan allowance...');
        try {
          await window.HRStorage.saveMasterData(nextMaster);
          toast(`Tarif allowance ${branch} (${grade}) disimpan: ${formatRupiah(dailyAllowance)}/hari.`, 'success');
          await refreshAllData(true);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });

      $$('.btn-edit-ta').forEach(btn => {
        btn.addEventListener('click', () => {
          const rule = getTravelAllowances().find(r => r.id === btn.getAttribute('data-ta-id'));
          if (rule) openTravelAllowanceEditModal(rule);
        });
      });

      $$('.btn-del-ta').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-ta-id');
          const rule = getTravelAllowances().find(r => r.id === id);
          if (!rule) return;
          if (!confirm(`Hapus ketentuan allowance untuk "${rule.branch}" (${rule.grade})?`)) return;
          const nextRules = getTravelAllowances().filter(r => r.id !== id);
          const nextMaster = Object.assign({}, state.data.masterData, { travelAllowances: nextRules });
          setLoading(true, 'Menghapus ketentuan allowance...');
          try {
            await window.HRStorage.saveMasterData(nextMaster);
            toast('Ketentuan allowance berhasil dihapus.', 'success');
            await refreshAllData(true);
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            setLoading(false);
          }
        });
      });
      return;
    }

    $('#master-add-form').addEventListener('submit', async e => {
      e.preventDefault();
      const rawVal = $('#master-new-value').value.trim();
      if (!rawVal) return;

      const currentList = [...getMasterList(activeCat.key)];
      const exists = currentList.some(item => item.toLowerCase() === rawVal.toLowerCase());
      if (exists) {
        toast(`${activeCat.singular} "${rawVal}" sudah ada dalam daftar.`, 'error');
        return;
      }

      currentList.push(rawVal);
      const nextMaster = Object.assign({}, state.data.masterData, { [activeCat.key]: currentList });
      setLoading(true, `Menambahkan ${activeCat.singular}...`);
      try {
        await window.HRStorage.saveMasterData(nextMaster);
        toast(`${activeCat.singular} "${rawVal}" berhasil ditambahkan!`, 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });

    $$('.btn-edit-master').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-idx'));
        const oldVal = items[idx];
        const usedCount = countMasterUsage(activeCat, oldVal);
        openMasterEditModal(activeCat, idx, oldVal, usedCount);
      });
    });

    $$('.btn-del-master').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-idx'));
        const targetVal = items[idx];
        if (items.length <= 1) {
          toast(`Minimal harus tersisa 1 item pada daftar ${activeCat.label}.`, 'error');
          return;
        }
        const usedCount = countMasterUsage(activeCat, targetVal);
        const unitLabel = activeCat.usageUnit || 'karyawan';
        const extraWarn = usedCount > 0 ? `\n\nCatatan: Saat ini ada ${usedCount} ${unitLabel} yang menggunakan "${targetVal}". Data lama tetap tersimpan, namun opsi ini tidak lagi muncul untuk pilihan baru.` : '';
        if (!confirm(`Hapus ${activeCat.singular} "${targetVal}" dari Master Data?${extraWarn}`)) return;

        const currentList = items.filter((_, i) => i !== idx);
        const nextMaster = Object.assign({}, state.data.masterData, { [activeCat.key]: currentList });
        setLoading(true, `Menghapus ${activeCat.singular}...`);
        try {
          await window.HRStorage.saveMasterData(nextMaster);
          toast(`${activeCat.singular} "${targetVal}" berhasil dihapus.`, 'success');
          await refreshAllData(true);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    });
  }

  function openMasterEditModal(cat, idx, oldVal, usedCount) {
    openModal({
      title: `Edit ${cat.singular}`,
      subtitle: `Mengubah nama item pada Master Data ${cat.label}`,
      bodyHtml: `
        <form id="master-edit-form">
          <div class="form-group">
            <label>Nama ${esc(cat.singular)} <span class="req">*</span></label>
            <input type="text" id="master-edit-input" required value="${esc(oldVal)}" />
          </div>
          ${usedCount > 0 ? `
            <label style="display:flex;align-items:flex-start;gap:9px;font-size:13px;color:#334155;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;cursor:pointer;">
              <input type="checkbox" id="master-sync-emp" checked style="margin-top:3px;" />
              <span>Perbarui otomatis pada <strong>${usedCount} ${esc(cat.usageUnit || 'karyawan')}</strong> yang saat ini menggunakan "${esc(oldVal)}"</span>
            </label>
          ` : ''}
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-save-master-edit">Simpan Perubahan</button>`,
      size: 'modal-sm'
    });

    const inp = $('#master-edit-input');
    setTimeout(() => { inp.focus(); inp.select(); }, 50);

    $('#btn-save-master-edit').addEventListener('click', async () => {
      const newVal = inp.value.trim();
      if (!newVal) {
        toast(`Nama ${cat.singular} tidak boleh kosong.`, 'error');
        return;
      }
      const list = [...getMasterList(cat.key)];
      const duplicate = list.some((item, i) => i !== idx && item.toLowerCase() === newVal.toLowerCase());
      if (duplicate) {
        toast(`${cat.singular} "${newVal}" sudah ada dalam daftar.`, 'error');
        return;
      }

      list[idx] = newVal;
      const syncChecked = $('#master-sync-emp') ? $('#master-sync-emp').checked : false;
      const renameInfo = (syncChecked && oldVal !== newVal)
        ? { collection: cat.collection || 'employees', field: cat.empField, oldValue: oldVal, newValue: newVal }
        : null;
      const nextMaster = Object.assign({}, state.data.masterData, { [cat.key]: list });

      setLoading(true, 'Menyimpan perubahan Master Data...');
      try {
        await window.HRStorage.saveMasterData(nextMaster, renameInfo);
        closeModal();
        toast(`${cat.singular} berhasil diperbarui menjadi "${newVal}".`, 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  function openTravelAllowanceEditModal(rule) {
    const branches = getMasterList('branches');
    const grades = getMasterList('grades');
    openModal({
      title: 'Edit Ketentuan Allowance Perjalanan Dinas',
      subtitle: 'Ubah nominal Allowance per hari sesuai Perusahaan / Site dan Level / Grade',
      bodyHtml: `
        <form id="ta-edit-form">
          <div class="form-group">
            <label>Perusahaan / Site (Tujuan)</label>
            <select id="ta-edit-branch">${renderSelectOptionsWithCurrent(branches, rule.branch)}</select>
          </div>
          <div class="form-group">
            <label>Level / Grade</label>
            <select id="ta-edit-grade">${renderSelectOptionsWithCurrent(grades, rule.grade)}</select>
          </div>
          <div class="form-group">
            <label>Nominal Allowance / Hari (Rp) <span class="req">*</span></label>
            <input type="number" id="ta-edit-amount" min="0" step="1" required value="${esc(rule.dailyAllowance)}" />
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-save-ta-edit">Simpan Perubahan</button>`,
      size: 'modal-sm'
    });

    const amtInp = $('#ta-edit-amount');
    setTimeout(() => { amtInp.focus(); amtInp.select(); }, 50);

    $('#btn-save-ta-edit').addEventListener('click', async () => {
      const branch = $('#ta-edit-branch').value;
      const grade = $('#ta-edit-grade').value;
      const dailyAllowance = Number(amtInp.value || 0);

      const rules = [...getTravelAllowances()];
      const dup = rules.find(r => r.id !== rule.id && r.branch === branch && r.grade === grade);
      if (dup) {
        toast(`Ketentuan untuk "${branch}" & "${grade}" sudah ada.`, 'error');
        return;
      }

      const idx = rules.findIndex(r => r.id === rule.id);
      if (idx >= 0) {
        rules[idx] = Object.assign({}, rules[idx], { branch, grade, dailyAllowance });
      }
      const nextMaster = Object.assign({}, state.data.masterData, { travelAllowances: rules });

      setLoading(true, 'Menyimpan perubahan allowance...');
      try {
        await window.HRStorage.saveMasterData(nextMaster);
        closeModal();
        toast(`Tarif allowance diperbarui menjadi ${formatRupiah(dailyAllowance)}/hari.`, 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * 5. USER MANAGEMENT VIEW (KHUSUS ADMIN)
   * ========================================================================*/
  function renderUsersPage() {
    const users = state.data.users || [];

    $('#main-content').innerHTML = `
          <div class="alert-inline alert-info" style="margin-bottom:16px;">
        <strong>Kontrol Akses Tim HR:</strong> Hanya <strong>Admin</strong> yang dapat menambahkan, mengubah role, mereset password, atau menonaktifkan user HR. Role <strong>Admin</strong> memiliki akses penuh termasuk Modul 03 (Kompensasi) seluruh penempatan; role <strong>HR Staff</strong> dapat melihat &amp; mengedit semua karyawan, namun khusus <strong>Modul 03 (Kompensasi)</strong> hanya dapat diakses untuk Penempatan <strong>Site</strong>.
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Daftar Akun Tim HR (${users.length} user)</h3>
            <p>Login portal dilakukan berdasarkan email yang terdaftar di tabel ini</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-user">+ Tambah User HR</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Nama &amp; Email</th><th>Role Akses</th><th>Departemen</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td>
                    <div class="emp-cell">
                      <div class="avatar-circle">${getInitials(u.name)}</div>
                      <div class="emp-cell-info">
                        <strong>${esc(u.name)} ${u.id === state.session.user.id ? '<span class="badge badge-blue">Anda</span>' : ''}</strong>
                        <small>${esc(u.email)}</small>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge ${u.role === 'Admin' ? 'badge-purple' : 'badge-blue'}">${esc(u.role)}</span></td>
                  <td>${esc(u.department || 'Human Resources')}</td>
                  <td><span class="badge ${statusBadgeClass(u.status)}">${esc(u.status)}</span></td>
                  <td>${u.lastLogin ? formatDate(u.lastLogin) : 'Belum pernah'}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-outline btn-xs btn-edit-user" data-uid="${esc(u.id)}">Edit</button>
                      ${u.id !== state.session.user.id ? `<button type="button" class="btn btn-danger-soft btn-xs btn-del-user" data-uid="${esc(u.id)}">Hapus</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#btn-add-user').addEventListener('click', () => openUserFormModal(null));
    $$('.btn-edit-user').forEach(btn => {
      btn.addEventListener('click', () => {
        const u = users.find(x => x.id === btn.getAttribute('data-uid'));
        if (u) openUserFormModal(u);
      });
    });
    $$('.btn-del-user').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Hapus akun user HR ini?')) return;
        setLoading(true, 'Menghapus user...');
        try {
          await window.HRStorage.deleteUser(btn.getAttribute('data-uid'));
          toast('User berhasil dihapus.', 'success');
          await refreshAllData(true);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          setLoading(false);
        }
      });
    });
  }

  function openUserFormModal(existingUser) {
    const isEdit = Boolean(existingUser);
    const u = existingUser || { id: '', name: '', email: '', role: 'HR Staff', department: 'Human Resources', status: 'Aktif' };

    openModal({
      title: isEdit ? `Edit User — ${u.name}` : 'Tambah User Tim HR Baru',
      subtitle: 'Hanya Admin yang dapat membuat dan mengatur hak akses user.',
      bodyHtml: `
        <form id="user-form">
          <div class="form-group"><label>Nama Lengkap <span class="req">*</span></label><input type="text" name="name" value="${esc(u.name)}" required placeholder="Contoh: Dewi Anggraini" /></div>
          <div class="form-group"><label>Email Login <span class="req">*</span></label><input type="email" name="email" value="${esc(u.email)}" required placeholder="dewi.hr@perusahaan.id" /></div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Role Akses</label>
              <select name="role">${renderSelectOptions(['HR Staff', 'Admin'], u.role)}</select>
            </div>
            <div class="form-group">
              <label>Status Akun</label>
              <select name="status">${renderSelectOptions(['Aktif', 'Nonaktif'], u.status)}</select>
            </div>
          </div>
          <div class="form-group"><label>Departemen / Tim</label><input type="text" name="department" value="${esc(u.department || 'Human Resources')}" /></div>
          <div class="form-group">
            <label>${isEdit ? 'Kata Sandi Baru (Kosongkan jika tidak ingin mengubah)' : 'Kata Sandi Awal *'}</label>
            <input type="password" name="password" ${isEdit ? '' : 'required'} minlength="6" placeholder="Minimal 6 karakter" />
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Batal</button><button type="button" class="btn btn-primary" id="btn-save-user">${isEdit ? 'Simpan Perubahan' : 'Buat Akun User'}</button>`,
      size: 'modal-sm'
    });

    $('#btn-save-user').addEventListener('click', async () => {
      const form = $('#user-form');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      setLoading(true, 'Menyimpan user...');
      try {
        await window.HRStorage.saveUser({
          id: u.id || undefined,
          name: fd.get('name'),
          email: fd.get('email'),
          role: fd.get('role'),
          status: fd.get('status'),
          department: fd.get('department'),
          password: fd.get('password') || undefined
        });
        closeModal();
        toast(isEdit ? 'Data user diperbarui.' : 'User baru berhasil ditambahkan!', 'success');
        await refreshAllData(true);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * 6. GOOGLE DRIVE & APPS SCRIPT SETTINGS VIEW (KHUSUS ADMIN)
   * ========================================================================*/
  function renderSettingsPage() {
    const currentUrl = window.HRStorage.getGasUrl();
    const online = window.HRStorage.isOnlineMode();
    const ssUrl = state.data.meta && state.data.meta.spreadsheetUrl;
    const driveUrl = state.data.meta && state.data.meta.driveFolderUrl;

    $('#main-content').innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Koneksi Google Apps Script (Google Sheets &amp; Drive)</h3>
              <p>Status saat ini: <span class="badge ${online ? 'badge-green' : 'badge-amber'}">${online ? 'Online — Terhubung Google Drive' : 'Mode Demo Lokal'}</span></p>
            </div>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label>URL Web App Google Apps Script</label>
              <input type="url" id="gas-url-input" value="${esc(currentUrl)}" placeholder="https://script.google.com/macros/s/AKfycb.../exec" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-test-save-gas">Test Koneksi &amp; Aktifkan Online</button>
              ${online ? `<button type="button" class="btn btn-outline btn-sm" id="btn-switch-demo">Kembali ke Mode Demo Lokal</button>` : ''}
            </div>

            <div id="gas-test-result" class="alert-inline hidden"></div>

            ${(ssUrl || driveUrl) ? `
              <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:12px;border-top:1px solid #e2e8f0;">
                ${ssUrl ? `<a href="${esc(ssUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Buka Google Sheets Database</a>` : ''}
                ${driveUrl ? `<a href="${esc(driveUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">Buka Folder Google Drive</a>` : ''}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>Langkah Cepat Hubungkan Google Drive (5 Menit)</h3>
              <p>Backend siap pakai tersedia di file <code>google-apps-script/Code.gs</code></p>
            </div>
          </div>
          <div class="card-body">
            <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:13.5px;color:#334155;">
              <li>Buka <a href="https://script.google.com" target="_blank" rel="noopener"><strong>script.google.com</strong></a> dengan akun Google kantor/HR, lalu buat <strong>New Project</strong>.</li>
              <li>Salin seluruh isi file <code>google-apps-script/Code.gs</code> dan tempel ke editor <code>Code.gs</code>.</li>
              <li>Pilih fungsi <code>setupInitialDatabase</code> lalu klik <strong>Run</strong> (izinkan akses Google Sheets &amp; Drive). Database Spreadsheet &amp; Folder Google Drive akan dibuat otomatis.</li>
              <li>Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>).</li>
              <li>Salin <strong>Web App URL</strong> yang muncul, lalu tempel di kolom sebelah kiri &amp; klik <strong>Test Koneksi</strong>.</li>
            </ol>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-header">
          <div>
            <h3>Ekspor &amp; Manajemen Data</h3>
            <p>Unduh salinan data karyawan atau reset data contoh pada Mode Demo Lokal</p>
          </div>
        </div>
        <div class="card-body" style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-settings-csv">⬇ CSV Database Karyawan</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-settings-mod4-csv">⬇ CSV Kehadiran, Cuti &amp; Lembur (Semua)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-settings-mod5-csv">⬇ CSV Kinerja, Pelatihan &amp; Karier (Semua)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-settings-mod6-csv">⬇ CSV Perjalanan Dinas (Semua)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-settings-json">Unduh Backup Lengkap (JSON)</button>
          ${!online ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-reset-demo">Reset Data Demo ke Awal</button>` : ''}
        </div>
      </div>
    `;

    $('#btn-test-save-gas').addEventListener('click', async () => {
      const url = $('#gas-url-input').value.trim();
      const box = $('#gas-test-result');
      box.classList.add('hidden');
      setLoading(true, 'Menguji koneksi ke Google Apps Script...');
      try {
        const res = await window.HRStorage.testGasConnection(url);
        window.HRStorage.setGasUrl(url);
        await window.HRStorage.logout();
        state.session = null;
        toast('Berhasil terhubung ke Google Sheets & Google Drive! Silakan login ulang dengan akun online.', 'success');
        showLandingView();
      } catch (err) {
        box.className = 'alert-inline alert-danger';
        box.textContent = 'Gagal terhubung: ' + err.message;
        box.classList.remove('hidden');
      } finally {
        setLoading(false);
      }
    });

    const swDemo = $('#btn-switch-demo');
    if (swDemo) {
      swDemo.addEventListener('click', async () => {
        if (!confirm('Beralih kembali ke Mode Demo Lokal? Anda akan diminta login ulang.')) return;
        window.HRStorage.setGasUrl('');
        await window.HRStorage.logout();
        state.session = null;
        showLandingView();
        toast('Beralih ke Mode Demo Lokal.', 'info');
      });
    }

    $('#btn-settings-csv').addEventListener('click', exportEmployeesCsv);
    $('#btn-settings-mod4-csv').addEventListener('click', () => exportModule4AllCsv(null));
    $('#btn-settings-mod5-csv').addEventListener('click', () => exportModule5AllCsv(null));
    $('#btn-settings-mod6-csv').addEventListener('click', () => exportBusinessTripsCsv(null));
    $('#btn-settings-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Database_HR_PT_BIE_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });

    const resetBtn = $('#btn-reset-demo');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        if (!confirm('Reset seluruh data Demo Lokal kembali ke data contoh awal?')) return;
        await window.HRStorage.resetDemoData();
        toast('Data Demo Lokal berhasil direset.', 'success');
        await refreshAllData();
      });
    }
  }

  function downloadCsvFile(headers, rows, filename, successMsg) {
    const csvCell = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(successMsg || `File ${filename} berhasil diunduh.`, 'success');
  }

  function safeFileSlug(str) {
    return String(str || 'Semua').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function findEmployeeMeta(empId) {
    const e = (state.data.employees || []).find(x => x.id === empId);
    return {
      code: (e && e.employment && e.employment.employeeCode) || '-',
      name: (e && e.personal && e.personal.fullName) || '-',
      dept: (e && e.employment && e.employment.department) || '-',
      quota: (e && e.employment && e.employment.annualLeaveQuota !== undefined) ? e.employment.annualLeaveQuota : 12
    };
  }

  function exportAttendanceCsv(emp) {
    const list = emp ? state.data.attendance.filter(a => a.employeeId === emp.id) : state.data.attendance;
    if (!list.length) return toast('Belum ada data Absensi & Shift untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Tanggal', 'Jadwal Shift', 'Check-In', 'Check-Out', 'Status Kehadiran', 'Keterlambatan (Menit)', 'Catatan', 'Nama Lampiran', 'Link Google Drive'];
    const rows = list.map(a => {
      const m = findEmployeeMeta(a.employeeId);
      return [m.code, m.name, m.dept, a.date, a.shift, a.checkIn, a.checkOut, a.status, a.lateMinutes || 0, a.notes, (a.attachment && a.attachment.fileName) || '', (a.attachment && a.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Absensi_Shift_${suffix}_${getTodayIso()}.csv`, 'File CSV Absensi & Shift berhasil diunduh.');
  }

  function exportLeavesCsv(emp) {
    const list = emp ? state.data.leaves.filter(l => l.employeeId === emp.id) : state.data.leaves;
    if (!list.length) return toast('Belum ada data Cuti & Izin untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Jenis Cuti / Izin', 'Tanggal Mulai', 'Tanggal Selesai', 'Jumlah Hari', 'Status Persetujuan', 'Alasan / Keterangan', 'Kuota Cuti Tahunan', 'Nama Lampiran', 'Link Google Drive'];
    const rows = list.map(l => {
      const m = findEmployeeMeta(l.employeeId);
      return [m.code, m.name, m.dept, l.leaveType, l.startDate, l.endDate, l.days, l.status, l.reason, m.quota, (l.attachment && l.attachment.fileName) || '', (l.attachment && l.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Cuti_Izin_${suffix}_${getTodayIso()}.csv`, 'File CSV Cuti & Izin berhasil diunduh.');
  }

  function exportOvertimesCsv(emp) {
    const list = emp ? state.data.overtimes.filter(o => o.employeeId === emp.id) : state.data.overtimes;
    if (!list.length) return toast('Belum ada data Pengajuan Lembur untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Tanggal Lembur', 'Jam Mulai', 'Jam Selesai', 'Total Jam', 'Status Persetujuan', 'Deskripsi Pekerjaan', 'Nama Lampiran SPL', 'Link Google Drive'];
    const rows = list.map(o => {
      const m = findEmployeeMeta(o.employeeId);
      return [m.code, m.name, m.dept, o.date, o.startTime, o.endTime, o.hours, o.status, o.taskDescription, (o.attachment && o.attachment.fileName) || '', (o.attachment && o.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Lembur_${suffix}_${getTodayIso()}.csv`, 'File CSV Lembur berhasil diunduh.');
  }

  function exportModule4AllCsv(emp) {
    const att = emp ? state.data.attendance.filter(x => x.employeeId === emp.id) : state.data.attendance;
    const lv = emp ? state.data.leaves.filter(x => x.employeeId === emp.id) : state.data.leaves;
    const ot = emp ? state.data.overtimes.filter(x => x.employeeId === emp.id) : state.data.overtimes;
    if (!att.length && !lv.length && !ot.length) {
      return toast('Belum ada data Kehadiran, Cuti, atau Lembur untuk diunduh.', 'info');
    }
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Modul / Kategori', 'Tanggal / Periode', 'Jenis / Shift', 'Waktu / Durasi', 'Status', 'Keterangan', 'Lampiran', 'Link Google Drive'];
    const rows = [];
    att.forEach(a => {
      const m = findEmployeeMeta(a.employeeId);
      rows.push([m.code, m.name, m.dept, 'Absensi & Shift', a.date, a.shift, `${a.checkIn || '-'} - ${a.checkOut || '-'}${Number(a.lateMinutes) > 0 ? ` (Telat ${a.lateMinutes} mnt)` : ''}`, a.status, a.notes, (a.attachment && a.attachment.fileName) || '', (a.attachment && a.attachment.webViewLink) || '']);
    });
    lv.forEach(l => {
      const m = findEmployeeMeta(l.employeeId);
      rows.push([m.code, m.name, m.dept, 'Cuti & Izin', `${l.startDate} s/d ${l.endDate}`, l.leaveType, `${l.days} hari`, l.status, l.reason, (l.attachment && l.attachment.fileName) || '', (l.attachment && l.attachment.webViewLink) || '']);
    });
    ot.forEach(o => {
      const m = findEmployeeMeta(o.employeeId);
      rows.push([m.code, m.name, m.dept, 'Lembur', o.date, 'Pengajuan Lembur', `${o.startTime} - ${o.endTime} (${o.hours} jam)`, o.status, o.taskDescription, (o.attachment && o.attachment.fileName) || '', (o.attachment && o.attachment.webViewLink) || '']);
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Kehadiran_Cuti_Lembur_${suffix}_${getTodayIso()}.csv`, 'File CSV Kehadiran, Cuti & Lembur berhasil diunduh.');
  }

  function exportPerformanceCsv(emp) {
    const list = emp ? state.data.performance.filter(p => p.employeeId === emp.id) : state.data.performance;
    if (!list.length) return toast('Belum ada data Evaluasi Kinerja / Pencapaian / SP untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Tanggal', 'Periode / Masa Berlaku', 'Kategori', 'Skor KPI/OKR', 'Predikat / Penghargaan', 'Tingkat SP', 'Penilai', 'Ringkasan Catatan', 'Nama Lampiran', 'Link Google Drive'];
    const rows = list.map(p => {
      const m = findEmployeeMeta(p.employeeId);
      return [m.code, m.name, m.dept, p.date, p.period, p.category, p.score, p.rating, p.spLevel, p.evaluator, p.summary, (p.attachment && p.attachment.fileName) || '', (p.attachment && p.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Evaluasi_Kinerja_SP_${suffix}_${getTodayIso()}.csv`, 'File CSV Evaluasi Kinerja, Pencapaian & SP berhasil diunduh.');
  }

  function exportDevelopmentCsv(emp) {
    const list = emp ? state.data.development.filter(d => d.employeeId === emp.id) : state.data.development;
    if (!list.length) return toast('Belum ada data Pendidikan, Sertifikasi, Pelatihan, atau On/Offboarding untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Kategori', 'Tanggal', 'Judul / Program / Jurusan', 'Jenjang Pendidikan', 'Institusi / Penyelenggara', 'Masa Berlaku', 'Catatan / Checklist', 'Nama Lampiran', 'Link Google Drive'];
    const rows = list.map(d => {
      const m = findEmployeeMeta(d.employeeId);
      return [m.code, m.name, m.dept, d.category, d.date, d.title, d.educationLevel, d.institution, d.validUntil, d.notes, (d.attachment && d.attachment.fileName) || '', (d.attachment && d.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Pendidikan_Pelatihan_Karier_${suffix}_${getTodayIso()}.csv`, 'File CSV Pendidikan, Pelatihan & Karier berhasil diunduh.');
  }

  function exportModule5AllCsv(emp) {
    const perf = emp ? state.data.performance.filter(x => x.employeeId === emp.id) : state.data.performance;
    const dev = emp ? state.data.development.filter(x => x.employeeId === emp.id) : state.data.development;
    if (!perf.length && !dev.length) {
      return toast('Belum ada data Kinerja, Pelatihan, atau Riwayat Karier untuk diunduh.', 'info');
    }
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'Bagian', 'Kategori', 'Tanggal', 'Judul / Periode', 'Nilai / Predikat / Jenjang', 'Penilai / Institusi', 'Masa Berlaku', 'Ringkasan / Catatan', 'Lampiran', 'Link Google Drive'];
    const rows = [];
    perf.forEach(p => {
      const m = findEmployeeMeta(p.employeeId);
      rows.push([m.code, m.name, m.dept, 'Evaluasi', p.category, p.date, p.period || '-', p.spLevel || [p.rating, p.score && p.score !== '-' ? `Skor ${p.score}` : ''].filter(Boolean).join(' • '), p.evaluator, '', p.summary, (p.attachment && p.attachment.fileName) || '', (p.attachment && p.attachment.webViewLink) || '']);
    });
    dev.forEach(d => {
      const m = findEmployeeMeta(d.employeeId);
      rows.push([m.code, m.name, m.dept, 'Pengembangan & Karier', d.category, d.date, d.title, d.educationLevel || '-', d.institution, d.validUntil || '', d.notes, (d.attachment && d.attachment.fileName) || '', (d.attachment && d.attachment.webViewLink) || '']);
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Kinerja_Pelatihan_Karier_${suffix}_${getTodayIso()}.csv`, 'File CSV Kinerja, Pelatihan & Karier berhasil diunduh.');
  }

  function exportBusinessTripsCsv(emp) {
    const list = emp ? (state.data.businessTrips || []).filter(t => t.employeeId === emp.id) : (state.data.businessTrips || []);
    if (!list.length) return toast('Belum ada data Perjalanan Dinas untuk diunduh.', 'info');
    const headers = ['NIP', 'Nama Karyawan', 'Departemen', 'No. Surat Tugas', 'Tujuan (Perusahaan / Site)', 'Level / Grade', 'Tanggal Berangkat', 'Tanggal Pulang', 'Durasi (Hari)', 'Allowance / Hari (Rp)', 'Subtotal Travel Allowance (Rp)', 'Rincian Biaya Lainnya', 'Total Biaya Lainnya (Rp)', 'Total Keseluruhan (Rp)', 'Status', 'Keperluan / Agenda', 'Nama Lampiran', 'Link Google Drive'];
    const rows = list.map(t => {
      const m = findEmployeeMeta(t.employeeId);
      const travelSub = Number(t.totalAllowance) || ((Number(t.days) || 0) * (Number(t.dailyAllowance) || 0));
      const otherList = Array.isArray(t.otherExpenses) ? t.otherExpenses : [];
      const otherDesc = otherList.map(x => `${x.description || 'Lainnya'}: Rp ${Number(x.amount || 0).toLocaleString('id-ID')}`).join('; ');
      const otherSub = otherList.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const grand = getTripGrandTotal(t);
      return [m.code, m.name, m.dept, t.letterNumber, t.destination, t.grade, t.startDate, t.endDate, t.days, t.dailyAllowance, travelSub, otherDesc, otherSub, grand, t.status, t.purpose, (t.attachment && t.attachment.fileName) || '', (t.attachment && t.attachment.webViewLink) || ''];
    });
    const suffix = emp ? safeFileSlug(`${emp.employment.employeeCode}_${emp.personal.fullName}`) : 'Semua_Karyawan';
    downloadCsvFile(headers, rows, `Perjalanan_Dinas_${suffix}_${getTodayIso()}.csv`, 'File CSV Perjalanan Dinas berhasil diunduh.');
  }

  function exportEmployeesCsv() {
    const headers = [
      'NIP', 'Nama Lengkap', 'NIK', 'NPWP', 'Tempat Lahir', 'Tanggal Lahir',
      'Jenis Kelamin', 'Status Pernikahan', 'Agama', 'Telepon/WA', 'Email Kantor', 'Email Pribadi',
      'Jabatan', 'Departemen', 'Perusahaan / Site', 'Penempatan Karyawan', 'Grade', 'Atasan Langsung', 'Tanggal Masuk', 'Tanggal Keluar / Resign', 'Status Kerja', 'Status Karyawan',
      'Akhir Kontrak',
      'PTKP', 'Bank', 'No Rekening', 'BPJS Kesehatan', 'BPJS Ketenagakerjaan', 'Gaji Pokok', 'Tunjangan Tetap', 'Tunjangan Tidak Tetap', 'Bonus/Komisi', 'Tunjangan Pajak', 'Tunjangan BPJS Kesehatan', 'Tunjangan BPJS Ketenagakerjaan'
    ];

    const csvCell = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    const rows = state.data.employees.map(e => {
      const p = e.personal || {};
      const em = e.employment || {};
      const c = e.compensation || {};
      const allowComp = canAccessCompensation(e);
      const arr = [
        em.employeeCode, p.fullName, p.nik, p.npwp, p.birthPlace, p.birthDate,
        p.gender, p.maritalStatus, p.religion, p.phone, p.workEmail, p.personalEmail,
        em.position, em.department, em.branch, getEmployeePlacement(e), em.grade, em.directManager, em.joinDate, em.resignDate || '', em.employmentStatus, getEffectiveActiveStatus(e),
        em.contractEndDate,
        allowComp ? c.ptkpStatus : '',
        allowComp ? c.bankName : '',
        allowComp ? c.bankAccountNumber : '',
        allowComp ? c.bpjsHealthNumber : '',
        allowComp ? c.bpjsEmploymentNumber : '',
        allowComp ? c.baseSalary : '',
        allowComp ? c.fixedAllowance : '',
        allowComp ? c.variableAllowance : '',
        allowComp ? c.bonusCommission : '',
        allowComp ? (c.taxAllowance || 0) : '',
        allowComp ? (c.bpjsHealthAllowance || 0) : '',
        allowComp ? (c.bpjsEmploymentAllowance || 0) : ''
      ];
      return arr.map(csvCell).join(',');
    });

    const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Database_HR_PT_BIE_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    toast('File CSV Database Karyawan berhasil diunduh.', 'success');
  }

  /* ==========================================================================
   * QUICK GAS SETUP MODAL FROM LANDING PAGE
   * ========================================================================*/
  function openQuickGasSetupModal() {
    const currentUrl = window.HRStorage.getGasUrl();
    openModal({
      title: 'Konfigurasi Backend Google Apps Script',
      subtitle: 'Hubungkan aplikasi ke Google Sheets & Google Drive Anda, atau kosongkan untuk Mode Demo Lokal.',
      bodyHtml: `
        <div class="form-group">
          <label>URL Web App Google Apps Script</label>
          <input type="url" id="quick-gas-url" value="${esc(currentUrl)}" placeholder="https://script.google.com/macros/s/AKfycb.../exec" />
        </div>
        <div id="quick-gas-msg" class="alert-inline hidden"></div>
        <p style="font-size:12.5px;color:#64748b;margin:0;">
          Belum memiliki URL? Lihat panduan lengkap di file <code>PANDUAN_SETUP_GOOGLE_DRIVE.md</code> menggunakan script <code>google-apps-script/Code.gs</code>.
        </p>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="btn-quick-demo-mode">Gunakan Mode Demo Lokal</button>
        <button type="button" class="btn btn-primary" id="btn-quick-test-save">Test &amp; Simpan URL</button>
      `,
      size: 'modal-sm'
    });

    $('#btn-quick-demo-mode').addEventListener('click', () => {
      window.HRStorage.setGasUrl('');
      updateConnectionIndicators();
      closeModal();
      toast('Mode Demo Lokal diaktifkan.', 'info');
    });

    $('#btn-quick-test-save').addEventListener('click', async () => {
      const url = $('#quick-gas-url').value.trim();
      const msg = $('#quick-gas-msg');
      msg.classList.add('hidden');
      if (!url) {
        window.HRStorage.setGasUrl('');
        updateConnectionIndicators();
        closeModal();
        return;
      }
      setLoading(true, 'Menguji koneksi Google Apps Script...');
      try {
        await window.HRStorage.testGasConnection(url);
        window.HRStorage.setGasUrl(url);
        updateConnectionIndicators();
        closeModal();
        toast('Terhubung ke Google Sheets & Google Drive! Silakan login.', 'success');
      } catch (err) {
        msg.className = 'alert-inline alert-danger';
        msg.textContent = err.message;
        msg.classList.remove('hidden');
      } finally {
        setLoading(false);
      }
    });
  }

  /* ==========================================================================
   * MOBILE SIDEBAR & GLOBAL EVENTS
   * ========================================================================*/
  function openMobileSidebar() {
    $('#sidebar').classList.add('open');
    $('#sidebar-backdrop').classList.remove('hidden');
  }
  function closeMobileSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebar-backdrop').classList.add('hidden');
  }

  function bindGlobalEvents() {
    // Landing page events
    $('#nav-focus-login').addEventListener('click', () => {
      $('#login-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => $('#login-email').focus(), 250);
    });

    $('#toggle-login-password').addEventListener('click', () => {
      const inp = $('#login-password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $$('.btn-demo').forEach(btn => {
      btn.addEventListener('click', () => {
        $('#login-email').value = btn.getAttribute('data-demo-email');
        $('#login-password').value = btn.getAttribute('data-demo-pass');
        $('#login-form').requestSubmit();
      });
    });

    $('#btn-open-gas-quick-setup').addEventListener('click', openQuickGasSetupModal);

    $('#login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const email = $('#login-email').value.trim();
      const pass = $('#login-password').value;
      const errBox = $('#login-error');
      errBox.classList.add('hidden');

      setLoading(true, 'Memverifikasi akun HR...');
      try {
        state.session = await window.HRStorage.login(email, pass);
        showAppView();
        state.route = 'dashboard';
        await refreshAllData(true);
        toast(`Selamat datang, ${state.session.user.name}!`, 'success');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        setLoading(false);
      }
    });

    // App shell events
    $$('.sidebar-link').forEach(btn => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-route')));
    });

    $('#btn-logout').addEventListener('click', async () => {
      await window.HRStorage.logout();
      state.session = null;
      $('#login-password').value = '';
      showLandingView();
      toast('Anda telah keluar dari Portal HR.', 'info');
    });

    $('#btn-topbar-add-employee').addEventListener('click', () => openEmployeeFormModal(null));
    $('#btn-sync-data').addEventListener('click', () => refreshAllData());
    $('#menu-toggle-btn').addEventListener('click', openMobileSidebar);
    $('#sidebar-close-btn').addEventListener('click', closeMobileSidebar);
    $('#sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    // Modal close events
    $('#modal-close-btn').addEventListener('click', closeModal);
    $('#modal-backdrop').addEventListener('click', closeModal);
    $('#modal-root').addEventListener('click', e => {
      if (e.target.closest('[data-close-modal]')) closeModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('#modal-root').classList.contains('hidden')) closeModal();
    });
  }

  /* ==========================================================================
   * BOOTSTRAP INIT
   * ========================================================================*/
  async function init() {
    bindGlobalEvents();
    updateConnectionIndicators();

    const existingSession = window.HRStorage.getSession();
    if (existingSession && existingSession.user) {
      state.session = existingSession;
      showAppView();
      await refreshAllData();
    } else {
      showLandingView();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
