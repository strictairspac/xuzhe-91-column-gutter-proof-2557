<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { cabinet, originalSlots, threeColumnRun, unplacedLines } from '../core/cabinet'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const shelf = computed(() => cabinet(app.state))
const slots = computed(() => originalSlots(app.state))
const threeColumn = computed(() => threeColumnRun(app.state))
const unsigned = computed(() => shelf.value.unsigned.filter(row => row.id !== threeColumn.value?.id))
const borrowable = computed(() => slots.value.filter(slot => slot.status !== 'withdrawn'))
const withdrawnSlots = computed(() => slots.value.filter(slot => slot.status === 'withdrawn'))

function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function submit() {
  error.value = workspace.sign(run.value.id, note.value)
  if (!error.value) note.value = ''
}
function reopen() {
  workspace.refresh()
}
function signOf(id: string) {
  return app.state.handoffs.find(item => item.runId === id)
}
/** 三栏短版里最需要改稿的那一段：未排行数最多的文字块，通常是旧门牌采集短记。 */
const worstFinding = computed(() => {
  if (!threeColumn.value) return
  return [...threeColumn.value.result.findings]
    .filter(finding => (finding.unplacedLines ?? 0) > 0)
    .sort((a, b) => (b.unplacedLines ?? 0) - (a.unplacedLines ?? 0))[0]
})
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <section class="panel cabinet-panel" data-testid="cabinet">
      <div class="actions cabinet-head">
        <h2>交接柜</h2>
        <StatusPill :tone="shelf.free ? 'neutral' : 'warn'">{{ shelf.used }} / {{ shelf.capacity }} 份 · 剩 {{ shelf.free }} 个柜位</StatusPill>
        <AppButton class="small-button" @click="reopen">重新开柜</AppButton>
      </div>
      <p class="muted">已签 {{ shelf.signed.length }} 份，未签 {{ shelf.unsigned.length }} 份。收样时只撤未签试样，已签版样和付印说明一字不动。</p>
      <div class="slot-grid">
        <article v-for="slot in slots" :key="slot.scenario" class="slot" :data-status="slot.status" data-testid="borrow-slot">
          <strong>{{ slot.scenario }}</strong>
          <template v-if="slot.status === 'signed' && slot.handoff">
            <StatusPill tone="good">已签付印，可取原样</StatusPill>
            <p class="signed-note">{{ slot.handoff.note }}<br /><small>{{ rowTime(slot.handoff.at) }}</small></p>
          </template>
          <template v-else-if="slot.status === 'available'">
            <StatusPill tone="neutral">未签样，可借原样</StatusPill>
            <p class="muted">原样仍在柜内，可交给先来的借阅人。</p>
          </template>
          <template v-else>
            <StatusPill tone="warn">已撤出</StatusPill>
            <p class="muted">来借时需要重新排样。</p>
          </template>
        </article>
        <article class="slot" :data-status="threeColumn ? 'signed' : 'withdrawn'" data-testid="three-column-slot">
          <strong>三栏短版</strong>
          <template v-if="threeColumn">
            <StatusPill :tone="signOf(threeColumn.id) ? 'good' : 'neutral'">{{ signOf(threeColumn.id) ? '已入柜并签发' : '已入柜，待签发' }}</StatusPill>
            <p class="muted">未排 {{ unplacedLines(threeColumn.result) }} 行<template v-if="worstFinding">，其中「{{ worstFinding.title }}」未排 {{ worstFinding.unplacedLines }} 行</template> · {{ rowTime(threeColumn.at) }}</p>
          </template>
          <template v-else>
            <StatusPill tone="warn">未入柜</StatusPill>
            <p class="muted">试排后按“三栏短版”收入本柜。</p>
          </template>
        </article>
      </div>
      <p class="borrow-note">明早借阅位：{{ borrowable.length >= 2 ? '两个原样都在柜内，谁先来先取其中一份；另一边来借时需重新排样。' : '只剩一份原样可借，另一边来借时需重新排样。' }}</p>
      <p v-if="withdrawnSlots.length" class="muted">已撤出：{{ withdrawnSlots.map(slot => slot.scenario).join('、') }}，来借时需重新排样。</p>
      <p class="muted">柜内另有 {{ unsigned.length }} 份未签试样可先撤出腾位。</p>
    </section>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="submit">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
