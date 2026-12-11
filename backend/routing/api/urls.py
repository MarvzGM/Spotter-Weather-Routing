from django.urls import path

from routing.api import views

urlpatterns = [
    path("health", views.HealthView.as_view()),
    path("trips", views.TripView.as_view()),
    path("geocode", views.GeocodeView.as_view()),
    path("incidents", views.IncidentsView.as_view()),
    path("rules", views.RulesView.as_view()),
]
