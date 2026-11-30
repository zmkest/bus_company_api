import { Module } from '@nestjs/common';
import { TripsModule } from './trips/trips.module.js';
import { RotationsModule } from './rotations/rotations.module.js';
import { CrewModule } from './crew/crew.module.js';

@Module({
  imports: [TripsModule, RotationsModule, CrewModule],
})
export class OperationsModule {}
