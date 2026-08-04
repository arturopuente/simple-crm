import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from "typeorm";
import { dateOnlyTransformer } from "../shared/date-only";
import { Lead } from "./Lead";
import { Stage } from "./Stage";

@Entity()
export class Opportunity {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Lead, lead => lead.opportunities, { eager: true, nullable: false, onDelete: "RESTRICT" })
    lead: Lead;

    @ManyToOne(() => Stage, stage => stage.opportunities, { eager: true, nullable: false, onDelete: "RESTRICT" })
    stage: Stage;

    @Column("real")
    value: number;

    @Column("real", { nullable: true })
    expectedValue: number;

    @Column("varchar", { nullable: true })
    name: string;

    @Column("date", { nullable: true, transformer: dateOnlyTransformer })
    startDate: Date | null;

    @Column("date", { nullable: true, transformer: dateOnlyTransformer })
    closeDate: Date | null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Column("simple-json", { nullable: true })
    customFields: Record<string, any> = {};
}
