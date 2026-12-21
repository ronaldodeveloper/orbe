'use client';

import { ArrowRightLeft, CalendarClock, Flag, GripVertical, Phone, Trophy, XCircle } from 'lucide-react';
import type { CSSProperties, DragEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { formatCurrency, formatDayMonth, formatPhone } from '@/lib/format';
import type { Brand, Lead, PipelineBoard, PipelineStage, TeamMember } from '@/types';

interface KanbanBoardProps {
  board: PipelineBoard;
  brand: Brand;
  team: TeamMember[];
  movingLeadId: string | null;
  draggingLeadId: string | null;
  dragOverStageId: string | null;
  onDragStart: (lead: Lead, stageId: string) => void;
  onDragEnd: () => void;
  onDragOverStage: (stageId: string | null) => void;
  onDropStage: (stageId: string) => void;
  onOpenLead: (lead: Lead) => void;
  onQuickMove: (lead: Lead, stageId: string) => void;
}

function stageTotal(stage: PipelineStage): number {
  return stage.leads.reduce((sum, lead) => sum + (lead.estimatedValue ?? 0), 0);
}

export function KanbanBoard({
  board,
  brand,
  team,
  movingLeadId,
  draggingLeadId,
  dragOverStageId,
  onDragStart,
  onDragEnd,
  onDragOverStage,
  onDropStage,
  onOpenLead,
  onQuickMove,
}: KanbanBoardProps) {
  const handleDragStart = (event: DragEvent<HTMLElement>, lead: Lead, stageId: string) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('select, button.kanban-card__open-link')) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', lead.id);
    onDragStart(lead, stageId);
  };

  return (
    <div className="kanban-scroll" role="region" aria-label={`Funil ${board.pipeline.name} de ${brand.name}`}>
      <div className="kanban-board" style={{ ['--stage-count' as string]: board.stages.length }}>
        {board.stages.map((stage) => {
          const isOver = dragOverStageId === stage.id;
          const total = stageTotal(stage);
          const stageStyle = { ['--stage-color' as string]: stage.color } as CSSProperties;
          return (
            <section
              key={stage.id}
              className={`kanban-col ${isOver ? 'is-over' : ''} ${stage.isWon ? 'is-won' : ''} ${stage.isLost ? 'is-lost' : ''}`.trim()}
              style={stageStyle}
              aria-label={`Etapa ${stage.name}: ${stage.leads.length} leads`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (dragOverStageId !== stage.id) onDragOverStage(stage.id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onDragOverStage(null);
              }}
              onDrop={(event) => {
                event.preventDefault();
                onDropStage(stage.id);
              }}
            >
              <header className="kanban-col__head">
                <div className="kanban-col__title-row">
                  <span className="kanban-col__dot" aria-hidden="true" />
                  <h2 className="kanban-col__name">{stage.name}</h2>
                  {stage.isWon ? (
                    <span className="kanban-col__badge kanban-col__badge--won" title="Etapa de ganho">
                      <Trophy size={11} aria-hidden="true" />
                      Ganho
                    </span>
                  ) : null}
                  {stage.isLost ? (
                    <span className="kanban-col__badge kanban-col__badge--lost" title="Etapa de perda">
                      <XCircle size={11} aria-hidden="true" />
                      Perda
                    </span>
                  ) : null}
                  <span className="kanban-col__count">{stage.leads.length}</span>
                </div>
                <p className="kanban-col__total">
                  {total > 0 ? formatCurrency(total) : 'Sem valor previsto'}
                  <span aria-hidden="true">·</span>
                  {stage.leads.length === 1 ? '1 lead' : `${stage.leads.length} leads`}
                </p>
              </header>

              <div className="kanban-col__body">
                {stage.leads.length === 0 ? (
                  <div className={`kanban-col__empty ${isOver ? 'is-over' : ''}`.trim()}>
                    <span className="kanban-col__empty-ring" aria-hidden="true" />
                    <p>{isOver ? 'Solte aqui para mover' : 'Nenhum lead nesta etapa'}</p>
                    <span>Arraste um cartão ou use “Mover para” em outro lead.</span>
                  </div>
                ) : (
                  <ul className="kanban-col__cards">
                    {stage.leads.map((lead) => {
                      const busy = movingLeadId === lead.id;
                      const dragging = draggingLeadId === lead.id;
                      const otherStages = board.stages.filter((item) => item.id !== lead.stageId);
                      return (
                        <li key={lead.id}>
                          <article
                            className={`kanban-card ${dragging ? 'is-dragging' : ''} ${busy ? 'is-busy' : ''} ${lead.status === 'LOST' ? 'is-lost' : ''}`.trim()}
                            draggable={!busy}
                            onDragStart={(event) => handleDragStart(event, lead, stage.id)}
                            onDragEnd={onDragEnd}
                            aria-busy={busy}
                          >
                            <button type="button" className="kanban-card__open-link" onClick={() => onOpenLead(lead)} aria-label={`Abrir detalhes do lead ${lead.contactName}`}>
                              <div className="kanban-card__top">
                                <Avatar name={lead.contactName} size="sm" tone="accent" accent={brand.theme.primary} />
                                <div className="kanban-card__ident">
                                  <span className="kanban-card__name">{lead.contactName}</span>
                                  <span className="kanban-card__phone">
                                    <Phone size={10} aria-hidden="true" />
                                    {formatPhone(lead.contactPhone)}
                                  </span>
                                </div>
                                <span className="kanban-card__grip" title="Arraste para mover de etapa" aria-hidden="true">
                                  <GripVertical size={14} />
                                </span>
                              </div>

                              {lead.estimatedValue > 0 ? (
                                <p className="kanban-card__value">{formatCurrency(lead.estimatedValue)}</p>
                              ) : (
                                <p className="kanban-card__value kanban-card__value--empty">Sem valor previsto</p>
                              )}

                              {lead.contactTags.length > 0 ? (
                                <div className="kanban-card__tags">
                                  {lead.contactTags.slice(0, 3).map((tag) => (
                                    <span key={tag} className="kanban-card__tag">
                                      {tag}
                                    </span>
                                  ))}
                                  {lead.contactTags.length > 3 ? (
                                    <span className="kanban-card__tag kanban-card__tag--more">+{lead.contactTags.length - 3}</span>
                                  ) : null}
                                </div>
                              ) : null}

                              {lead.status === 'LOST' && lead.lossReason ? (
                                <p className="kanban-card__loss" title={lead.lossReason}>
                                  <Flag size={11} aria-hidden="true" />
                                  {lead.lossReason}
                                </p>
                              ) : null}

                              <div className="kanban-card__meta">
                                {lead.assignedUserId ? (
                                  <span className="kanban-card__assignee" title={`Responsável: ${lead.assignedUserName ?? 'atendente'}`}>
                                    <Avatar name={lead.assignedUserName ?? '?'} size="xs" tone="neutral" />
                                    {(lead.assignedUserName ?? 'Atendente').split(' ')[0]}
                                  </span>
                                ) : (
                                  <span className="kanban-card__assignee kanban-card__assignee--queue">Fila geral</span>
                                )}
                                <span className="kanban-card__date" title={`Criado em ${formatDayMonth(lead.createdAt)}`}>
                                  <CalendarClock size={11} aria-hidden="true" />
                                  {formatDayMonth(lead.createdAt)}
                                </span>
                              </div>
                            </button>

                            <div className="kanban-card__move">
                              <ArrowRightLeft size={12} aria-hidden="true" />
                              <label className="sr-only" htmlFor={`move-${lead.id}`}>
                                Mover {lead.contactName} para outra etapa
                              </label>
                              <select
                                id={`move-${lead.id}`}
                                className="kanban-card__move-select"
                                value=""
                                disabled={busy || otherStages.length === 0}
                                onChange={(event) => {
                                  const target = event.target.value;
                                  if (target) onQuickMove(lead, target);
                                }}
                              >
                                <option value="" disabled>
                                  {busy ? 'Movendo…' : 'Mover para…'}
                                </option>
                                {otherStages.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export type { TeamMember };
