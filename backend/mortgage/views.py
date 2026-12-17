"""REST API views for One RM Analytics & Consumer Lending dashboards."""
from django.conf import settings
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.reverse import reverse

from mortgage.models import MortgageCustomer
from mortgage.serializers import MortgageCustomerSerializer
from mortgage.services.analytics import (
    build_consumer_lending_overview,
    build_er_dashboard,
    build_filter_options,
    build_kpr_dashboard,
    build_rm_analytics,
    build_rm_performance,
    build_wcl_dashboard,
    query_customers_dataframe,
)
from mortgage.services.excel_loader import get_mortgage_dataframe


def _safe_dashboard_response(builder, *args, **kwargs):
    try:
        return Response(builder(*args, **kwargs))
    except KeyError as exc:
        return Response({'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)
    except FileNotFoundError as exc:
        return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    except RuntimeError as exc:
        return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)


@api_view(['GET'])
def api_root(request, format=None):
    """API root listing all available dashboard and customer endpoints."""
    return Response({
        'service': 'One RM Analytics & Consumer Lending API',
        'dataSource': settings.DATA_SOURCE,
        'dbEngine': settings.DB_ENGINE,
        'endpoints': {
            'health': reverse('health-check', request=request, format=format),
            'consumer_lending_overview': reverse('consumer-lending-overview', request=request, format=format),
            'kpr_dashboard': reverse('kpr-dashboard', request=request, format=format),
            'rm_analytics': reverse('rm-analytics', request=request, format=format),
            'rm_performance': reverse('rm-performance', request=request, format=format),
            'wcl_dashboard': reverse('wcl-dashboard', request=request, format=format),
            'er_dashboard': reverse('er-dashboard', request=request, format=format),
            'mortgage_filters': reverse('mortgage-filters', request=request, format=format),
            'mortgage_customers': reverse('mortgage-customer-list', request=request, format=format),
        },
    })


@api_view(['GET'])
def health_check(request):
    """Verify backend health, configured DB engine, and active data source."""
    db_count = None
    try:
        db_count = MortgageCustomer.objects.count()
    except Exception:
        db_count = None

    excel_exists = settings.MORTGAGE_EXCEL_PATH.exists()
    return Response({
        'status': 'ok',
        'dataSource': settings.DATA_SOURCE,
        'dbEngine': settings.DB_ENGINE,
        'dbCustomerCount': db_count,
        'mortgageExcelPath': str(settings.MORTGAGE_EXCEL_PATH),
        'mortgageExcelExists': excel_exists,
    })


@api_view(['GET'])
def kpr_dashboard_view(request):
    """KPR Audit & KPR Collection Monitoring payload (all regions or ?region=...)."""
    region = request.query_params.get('region')
    return _safe_dashboard_response(build_kpr_dashboard, region=region)


@api_view(['GET'])
def rm_performance_view(request):
    """One RM Performance scatter & peer benchmark (?area=..., ?min_accounts=5)."""
    area = request.query_params.get('area')
    try:
        min_accounts = int(request.query_params.get('min_accounts', 5))
    except ValueError:
        return Response({'detail': 'min_accounts must be an integer'}, status=status.HTTP_400_BAD_REQUEST)
    return _safe_dashboard_response(build_rm_performance, area=area, min_accounts=min_accounts)


@api_view(['GET'])
def rm_analytics_view(request):
    """One RM Analytics region list & opportunity cockpit (?area=...)."""
    area = request.query_params.get('area')
    return _safe_dashboard_response(build_rm_analytics, area=area)


@api_view(['GET'])
def consumer_lending_overview_view(request):
    """Main Menu / Region Selection / Regional Dashboard / Product Selection / Mortgage slide."""
    region = request.query_params.get('region')
    return _safe_dashboard_response(build_consumer_lending_overview, region=region)


@api_view(['GET'])
def wcl_dashboard_view(request):
    """Wealth Credit Line audit dashboard (?region=...)."""
    region = request.query_params.get('region')
    return _safe_dashboard_response(build_wcl_dashboard, region=region)


@api_view(['GET'])
def er_dashboard_view(request):
    """CA Platform ER dashboard."""
    return _safe_dashboard_response(build_er_dashboard)


@api_view(['GET'])
def mortgage_filters_view(request):
    """Filter options for customer drill-down."""
    return _safe_dashboard_response(build_filter_options)


@api_view(['GET'])
def mortgage_customer_list_view(request):
    """Paginated customer/facility list from DB (when active) or Excel."""
    _, source_mode, _ = get_mortgage_dataframe()
    params = request.query_params

    if source_mode == 'db':
        qs = MortgageCustomer.objects.all()
        if params.get('region'):
            qs = qs.filter(region=params['region'])
        if params.get('branch_code'):
            qs = qs.filter(branch_code=params['branch_code'])
        if params.get('product_id'):
            qs = qs.filter(product_id=params['product_id'])
        if params.get('status'):
            qs = qs.filter(status=int(params['status']))
        if params.get('kolektibilitas'):
            qs = qs.filter(kolektibilitas=int(params['kolektibilitas']))
        if params.get('npl') in {'true', '1', 'Y'}:
            qs = qs.filter(npl_flag=True)
        elif params.get('npl') in {'false', '0', 'N'}:
            qs = qs.filter(npl_flag=False)
        if params.get('sales_rcs'):
            qs = qs.filter(sales_rcs=params['sales_rcs'])
        if params.get('referal'):
            qs = qs.filter(referal=params['referal'])
        if params.get('dpd_min'):
            qs = qs.filter(days_past_due__gte=int(params['dpd_min']))
        if params.get('search'):
            q = params['search'].strip()
            qs = qs.filter(
                Q(account_no__icontains=q)
                | Q(customer_cif__icontains=q)
                | Q(customer_name__icontains=q)
                | Q(sales_rcs__icontains=q)
            )

        ordering_map = {
            'os': 'balance_idr',
            '-os': '-balance_idr',
            'plafon': 'original_balance_idr',
            '-plafon': '-original_balance_idr',
            'dpd': 'days_past_due',
            '-dpd': '-days_past_due',
            'open_date': 'open_date',
            '-open_date': '-open_date',
            'interest_rate': 'interest_rate',
            '-interest_rate': '-interest_rate',
            'account_no': 'account_no',
            '-account_no': '-account_no',
        }
        qs = qs.order_by(ordering_map.get(params.get('ordering', 'account_no'), 'account_no'))

        paginator = PageNumberPagination()
        paginator.page_size = min(200, max(1, int(params.get('page_size', 50))))
        page_qs = paginator.paginate_queryset(qs, request)
        serializer = MortgageCustomerSerializer(page_qs, many=True)
        return paginator.get_paginated_response(serializer.data)

    results, total = query_customers_dataframe(params)
    page = max(1, int(params.get('page', 1)))
    page_size = min(200, max(1, int(params.get('page_size', 50))))
    return Response({
        'count': total,
        'page': page,
        'page_size': page_size,
        'results': results,
    })


@api_view(['GET'])
def mortgage_customer_detail_view(request, account_no: str):
    """Single customer/facility detail by Account_No."""
    df, source_mode, _ = get_mortgage_dataframe()
    if source_mode == 'db':
        try:
            obj = MortgageCustomer.objects.get(account_no=account_no)
        except MortgageCustomer.DoesNotExist:
            return Response({'detail': 'Account not found'}, status=status.HTTP_404_NOT_FOUND)
        return Response(MortgageCustomerSerializer(obj).data)

    results, _ = query_customers_dataframe({'search': account_no, 'page': '1', 'page_size': '50'})
    exact = next((r for r in results if r['account_no'] == account_no), None)
    if exact is None:
        return Response({'detail': 'Account not found'}, status=status.HTTP_404_NOT_FOUND)
    return Response(exact)
