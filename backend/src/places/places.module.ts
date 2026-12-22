import { Module } from '@nestjs/common';
import { PlacesController } from './places.controller.js';
import { PlacesService } from './places.service.js';

/** Google Maps for the website's address form. */
@Module({ controllers: [PlacesController], providers: [PlacesService] })
export class PlacesModule {}
