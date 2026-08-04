import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from "typeorm";
import { Opportunity } from "./Opportunity";

@Entity()
export class Lead {
    @PrimaryGeneratedColumn()
    id: number;

    @Column("varchar")
    firstName: string;

    @Column("varchar")
    lastName: string;

    @Column("integer")
    age: number;

    @Column("varchar")
    phoneNumber: string;

    @Column("simple-json", { nullable: true })
    customFields: Record<string, string> = {};

    @OneToMany(() => Opportunity, opportunity => opportunity.lead)
    opportunities: Opportunity[];
}
