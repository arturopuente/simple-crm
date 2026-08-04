import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from "typeorm";
import { Opportunity } from "./Opportunity";

export type StageStatus = "pending" | "won" | "lost";

@Entity()
export class Stage {
    @PrimaryGeneratedColumn()
    id: number;

    @Column("varchar")
    name: string;

    @Column("varchar")
    status: StageStatus;

    @Column("real")
    conversionLikelihood: number;

    @Column("integer")
    order: number;

    /**
     * Denormalized cache of the sum of `expectedValue` across this stage's opportunities.
     * Always rewritten from the opportunities themselves — never patched with deltas.
     * See `recalculateStages` / `refreshStageTotals` in the stages service.
     */
    @Column("real", { default: 0 })
    expectedValue: number;

    @OneToMany(() => Opportunity, opportunity => opportunity.stage)
    opportunities: Opportunity[];
}
